"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { solicitudes, acompanantes, profiles } from "@/lib/db/schema";
import { getSessionUser } from "@/lib/auth/session";
import { getMiAcompananteId } from "@/lib/db/queries/acompanante";
import { permitir } from "@/lib/seguridad/rateLimit";
import {
  emailNuevaSolicitud,
  emailSolicitudAceptada,
  emailSolicitudRechazada,
} from "@/lib/email";

type Modalidad = "presencial" | "remoto" | "ambos";

async function getClienteContacto(
  userId: string
): Promise<{ email: string | null; nombre: string | null; idioma: string | null }> {
  const [p] = await db
    .select({
      email: profiles.email,
      nombre: profiles.nombre,
      idioma: profiles.idiomaPreferido,
    })
    .from(profiles)
    .where(eq(profiles.id, userId))
    .limit(1);
  return {
    email: p?.email ?? null,
    nombre: p?.nombre ?? null,
    idioma: p?.idioma ?? null,
  };
}

export async function crearSolicitud(formData: FormData): Promise<void> {
  const user = await getSessionUser();
  if (!user) redirect("/auth/login");

  const acompananteId = ((formData.get("acompanante_id") as string | null) || "").trim();
  const descripcion = ((formData.get("descripcion") as string | null) || "").trim().slice(0, 2000);
  const detalleServicio =
    ((formData.get("detalle_servicio") as string | null) || "").slice(0, 2000) || null;
  const fechaHoraDeseadaRaw = (formData.get("fecha_hora_deseada") as string | null) || null;
  const modalidadRaw = formData.get("modalidad") as string;
  const zona = ((formData.get("zona") as string | null) || "").slice(0, 200) || null;

  // Validación: acompañante activo, modalidad conocida, fecha válida, límite.
  const [destino] = acompananteId
    ? await db
        .select({ slug: acompanantes.slug })
        .from(acompanantes)
        .where(and(eq(acompanantes.id, acompananteId), eq(acompanantes.activo, true)))
        .limit(1)
    : [];
  if (!destino) redirect("/directorio");
  const volver = `/${destino.slug}/solicitar`;
  if (!descripcion) redirect(volver);
  if (!["presencial", "remoto", "ambos"].includes(modalidadRaw)) redirect(volver);
  const modalidad = modalidadRaw as Modalidad;
  const fechaDeseada = fechaHoraDeseadaRaw ? new Date(fechaHoraDeseadaRaw) : null;
  if (fechaDeseada && Number.isNaN(fechaDeseada.getTime())) redirect(volver);
  if (!(await permitir(`solicitud:user:${user.id}`, 10, 60 * 60))) redirect(volver);

  await db.insert(solicitudes).values({
    acompananteId,
    clienteId: user.id,
    descripcion,
    detalleServicio,
    fechaHoraDeseada: fechaDeseada,
    modalidad,
    zona,
    estado: "pendiente",
  });

  const [acomp] = await db
    .select({
      nombrePublico: acompanantes.nombrePublico,
      emailContacto: acompanantes.emailContacto,
      idioma: profiles.idiomaPreferido,
    })
    .from(acompanantes)
    .leftJoin(profiles, eq(profiles.id, acompanantes.profileId))
    .where(eq(acompanantes.id, acompananteId))
    .limit(1);

  if (acomp?.emailContacto) {
    const cliente = await getClienteContacto(user.id);
    emailNuevaSolicitud({
      toEmail: acomp.emailContacto,
      clienteNombre: cliente.nombre ?? user.email ?? "Un cliente",
      acompananteNombre: acomp.nombrePublico,
      descripcion,
      idioma: acomp.idioma ?? undefined,
    });
  }

  revalidatePath("/cliente/solicitudes");
  redirect("/cliente/solicitudes");
}

export async function aceptarSolicitud(formData: FormData): Promise<void> {
  const user = await getSessionUser();
  if (!user) redirect("/auth/login");

  const solicitudId = formData.get("solicitud_id") as string;
  const precioRaw = formData.get("precio_propuesto") as string | null;
  const precioPropuesto = precioRaw ? Number(precioRaw) : null;

  const acompananteId = await getMiAcompananteId(user.id);
  if (!acompananteId) {
    revalidatePath("/acompanante/solicitudes");
    return;
  }
  const [acomp] = await db
    .select({ nombrePublico: acompanantes.nombrePublico, slug: acompanantes.slug })
    .from(acompanantes)
    .where(eq(acompanantes.id, acompananteId))
    .limit(1);

  const [solicitud] = await db
    .select({ clienteId: solicitudes.clienteId })
    .from(solicitudes)
    .where(and(eq(solicitudes.id, solicitudId), eq(solicitudes.acompananteId, acompananteId)))
    .limit(1);

  await db
    .update(solicitudes)
    .set({
      estado: "aceptada",
      precioPropuesto: precioPropuesto === null ? null : precioPropuesto.toString(),
    })
    .where(and(eq(solicitudes.id, solicitudId), eq(solicitudes.acompananteId, acompananteId)));

  if (solicitud && acomp) {
    const cliente = await getClienteContacto(solicitud.clienteId);
    if (cliente.email) {
      emailSolicitudAceptada({
        toEmail: cliente.email,
        clienteNombre: cliente.nombre ?? "Cliente",
        acompananteNombre: acomp.nombrePublico,
        acompananteSlug: acomp.slug,
        precio: precioPropuesto,
        idioma: cliente.idioma ?? undefined,
      });
    }
  }

  revalidatePath("/acompanante/solicitudes");
}

export async function rechazarSolicitud(formData: FormData): Promise<void> {
  const user = await getSessionUser();
  if (!user) redirect("/auth/login");

  const solicitudId = formData.get("solicitud_id") as string;

  const acompananteId = await getMiAcompananteId(user.id);
  if (!acompananteId) {
    revalidatePath("/acompanante/solicitudes");
    return;
  }
  const [acomp] = await db
    .select({ nombrePublico: acompanantes.nombrePublico })
    .from(acompanantes)
    .where(eq(acompanantes.id, acompananteId))
    .limit(1);

  const [solicitud] = await db
    .select({ clienteId: solicitudes.clienteId })
    .from(solicitudes)
    .where(and(eq(solicitudes.id, solicitudId), eq(solicitudes.acompananteId, acompananteId)))
    .limit(1);

  await db
    .update(solicitudes)
    .set({ estado: "rechazada" })
    .where(and(eq(solicitudes.id, solicitudId), eq(solicitudes.acompananteId, acompananteId)));

  if (solicitud && acomp) {
    const cliente = await getClienteContacto(solicitud.clienteId);
    if (cliente.email) {
      emailSolicitudRechazada({
        toEmail: cliente.email,
        clienteNombre: cliente.nombre ?? "Cliente",
        acompananteNombre: acomp.nombrePublico,
        idioma: cliente.idioma ?? undefined,
      });
    }
  }

  revalidatePath("/acompanante/solicitudes");
}
