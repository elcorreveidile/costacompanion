"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, gt, inArray, isNull } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  reservas,
  acompanantes,
  disponibilidad,
  profiles,
  servicios,
} from "@/lib/db/schema";
import { getSessionUser } from "@/lib/auth/session";
import { getMiAcompananteId } from "@/lib/db/queries/acompanante";
import { isLocale, localePath } from "@/lib/i18n/config";
import { getStripe } from "@/lib/stripe";
import { iniciarCobroAcompanante } from "@/lib/acompanante/altaCobro";
import {
  asignarEnlaceSiRemota,
  validarEnlaceVideo,
} from "@/lib/reservas/videollamada";
import {
  emailNuevaReserva,
  emailReservaConfirmada,
  emailReservaRechazada,
} from "@/lib/email";
import { enviarPushAPerfil } from "@/lib/push/send";
import { pushStrings } from "@/lib/push/strings";
import { fechaHoraMadrid } from "@/lib/tiempo";
import { permitir } from "@/lib/seguridad/rateLimit";

const MODALIDADES: readonly string[] = ["presencial", "remoto", "ambos"];
const TEXTO_MAX = 2000;

function formatFecha(iso: string | Date) {
  return new Date(iso).toLocaleString("es-ES", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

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

type Modalidad = "presencial" | "remoto" | "ambos";

export async function crearReserva(formData: FormData): Promise<void> {
  const user = await getSessionUser();
  if (!user) redirect("/auth/login");

  const acompananteId = ((formData.get("acompanante_id") as string | null) || "").trim();
  const servicioId = (formData.get("servicio_id") as string | null) || null;
  const disponibilidadId = (formData.get("disponibilidad_id") as string | null) || null;
  const fechaHoraRaw = formData.get("fecha_hora") as string;
  const modalidadRaw = formData.get("modalidad") as string;
  const zona = ((formData.get("zona") as string | null) || "").slice(0, 200) || null;
  const detalleServicio =
    ((formData.get("detalle_servicio") as string | null) || "").slice(0, TEXTO_MAX) || null;

  // ── Validación en servidor (antes no había ninguna) ──
  const [acompValido] = acompananteId
    ? await db
        .select({ slug: acompanantes.slug, profileId: acompanantes.profileId })
        .from(acompanantes)
        .where(and(eq(acompanantes.id, acompananteId), eq(acompanantes.activo, true)))
        .limit(1)
    : [];
  if (!acompValido) redirect("/directorio");
  const volver = `/${acompValido.slug}/reservar`;
  if (acompValido.profileId === user.id) redirect(volver);

  if (!MODALIDADES.includes(modalidadRaw)) redirect(volver);
  const modalidad = modalidadRaw as Modalidad;

  let fechaHora = new Date(fechaHoraRaw);

  if (servicioId) {
    const [svc] = await db
      .select({ id: servicios.id })
      .from(servicios)
      .where(
        and(
          eq(servicios.id, servicioId),
          eq(servicios.acompananteId, acompananteId),
          eq(servicios.activo, true)
        )
      )
      .limit(1);
    if (!svc) redirect(volver);
  }

  if (disponibilidadId) {
    // La franja debe ser del acompañante, estar abierta y ser futura; la hora
    // de la reserva es la de la franja (no la que mande el formulario).
    const [franja] = await db
      .select({ fechaHora: disponibilidad.fechaHora })
      .from(disponibilidad)
      .where(
        and(
          eq(disponibilidad.id, disponibilidadId),
          eq(disponibilidad.acompananteId, acompananteId),
          eq(disponibilidad.estado, "abierto"),
          gt(disponibilidad.fechaHora, new Date())
        )
      )
      .limit(1);
    if (!franja) redirect(volver);
    fechaHora = franja.fechaHora;
  }

  if (Number.isNaN(fechaHora.getTime()) || fechaHora.getTime() <= Date.now()) {
    redirect(volver);
  }

  if (!(await permitir(`reserva:user:${user.id}`, 10, 60 * 60))) redirect(volver);

  const [nueva] = await db
    .insert(reservas)
    .values({
      acompananteId,
      clienteId: user.id,
      servicioId,
      disponibilidadId,
      fechaHora,
      modalidad,
      zona,
      detalleServicio,
      estado: "pendiente",
    })
    .returning({ id: reservas.id });

  // Notificar al acompañante
  const [acomp] = await db
    .select({
      nombrePublico: acompanantes.nombrePublico,
      emailContacto: acompanantes.emailContacto,
      slug: acompanantes.slug,
      profileId: acompanantes.profileId,
      idioma: profiles.idiomaPreferido,
    })
    .from(acompanantes)
    .leftJoin(profiles, eq(profiles.id, acompanantes.profileId))
    .where(eq(acompanantes.id, acompananteId))
    .limit(1);

  const cliente = await getClienteContacto(user.id);
  const clienteNombre = cliente.nombre ?? user.email ?? "Un cliente";
  let servicioNombre: string | undefined;
  if (servicioId) {
    const [svc] = await db
      .select({ titulo: servicios.titulo })
      .from(servicios)
      .where(eq(servicios.id, servicioId))
      .limit(1);
    servicioNombre = (svc?.titulo as { es?: string } | undefined)?.es;
  }

  if (acomp?.emailContacto) {
    emailNuevaReserva({
      toEmail: acomp.emailContacto,
      clienteNombre,
      acompananteNombre: acomp.nombrePublico,
      fechaStr: formatFecha(fechaHora),
      servicioNombre,
      idioma: acomp.idioma ?? undefined,
    });
  }
  if (acomp?.profileId) {
    const p = pushStrings[isLocale(acomp.idioma) ? acomp.idioma : "es"];
    enviarPushAPerfil(acomp.profileId, {
      title: p.nuevaReservaTitle,
      body: p.nuevaReservaBody({
        clienteNombre,
        fechaStr: formatFecha(fechaHora),
      }),
      url: "/acompanante/reservas",
      tag: `reserva-${nueva.id}`,
    }).catch((e) => console.error("push reserva (acompañante):", e));
  }

  revalidatePath("/cliente/reservas");
  if (user.rol === "cliente") {
    redirect("/cliente/reservas");
  } else {
    redirect(`/${acomp?.slug ?? ""}`);
  }
}

export async function cancelarReserva(formData: FormData): Promise<void> {
  const user = await getSessionUser();
  if (!user) redirect("/auth/login");

  const reservaId = formData.get("reserva_id") as string;

  // Solo reservas ANTIGUAS (sin método de pago) y activas. Las gestiones se
  // cancelan por cancelarReservaGestion, que aplica la política y reembolsa.
  const canceladas = await db
    .update(reservas)
    .set({ estado: "cancelada", canceladaAt: new Date(), canceladaPor: "cliente" })
    .where(
      and(
        eq(reservas.id, reservaId),
        eq(reservas.clienteId, user.id),
        isNull(reservas.metodoPago),
        inArray(reservas.estado, ["pendiente", "confirmada"])
      )
    )
    .returning({ disponibilidadId: reservas.disponibilidadId });

  const disponibilidadId = canceladas[0]?.disponibilidadId;
  if (disponibilidadId) {
    await db
      .update(disponibilidad)
      .set({ estado: "abierto" })
      .where(eq(disponibilidad.id, disponibilidadId));
  }

  revalidatePath("/cliente/reservas");
}

export async function confirmarReserva(formData: FormData): Promise<void> {
  const user = await getSessionUser();
  if (!user) redirect("/auth/login");

  const reservaId = formData.get("reserva_id") as string;
  const acompananteId = await getMiAcompananteId(user.id);
  if (!acompananteId) {
    revalidatePath("/acompanante/reservas");
    return;
  }

  const [acomp] = await db
    .select({
      nombrePublico: acompanantes.nombrePublico,
      slug: acompanantes.slug,
      stripeCustomerId: acompanantes.stripeCustomerId,
    })
    .from(acompanantes)
    .where(eq(acompanantes.id, acompananteId))
    .limit(1);

  const [reserva] = await db
    .select({
      disponibilidadId: reservas.disponibilidadId,
      clienteId: reservas.clienteId,
      fechaHora: reservas.fechaHora,
    })
    .from(reservas)
    .where(and(eq(reservas.id, reservaId), eq(reservas.acompananteId, acompananteId)))
    .limit(1);

  // Solo pendientes y sin cobro con tarjeta pendiente: una gestión con tarjeta
  // se confirma SOLO por el webhook de Stripe al pagarse.
  const confirmadas = await db
    .update(reservas)
    .set({ estado: "confirmada" })
    .where(
      and(
        eq(reservas.id, reservaId),
        eq(reservas.acompananteId, acompananteId),
        eq(reservas.estado, "pendiente"),
        inArray(reservas.estadoPago, ["no_aplica", "pendiente_cobro"])
      )
    )
    .returning({ id: reservas.id });
  if (confirmadas.length === 0) {
    revalidatePath("/acompanante/reservas");
    return;
  }

  // Gestión remota sin enlace ⇒ sala Jitsi autogenerada (no-op en legacy/presencial).
  await asignarEnlaceSiRemota(reservaId);

  if (reserva?.disponibilidadId) {
    await db
      .update(disponibilidad)
      .set({ estado: "cerrado" })
      .where(eq(disponibilidad.id, reserva.disponibilidadId));
  }

  // 1ª reserva confirmada → arranca el cobro (49 € alta + 19 €/mes). Idempotente
  // por stripe_customer_id; no bloquea la confirmación si el cobro falla.
  if (reserva && !acomp?.stripeCustomerId) {
    iniciarCobroAcompanante(acompananteId).catch((e) =>
      console.error("iniciarCobroAcompanante (confirmarReserva):", e)
    );
  }

  if (reserva && acomp) {
    const cliente = await getClienteContacto(reserva.clienteId);
    if (cliente.email) {
      emailReservaConfirmada({
        toEmail: cliente.email,
        clienteNombre: cliente.nombre ?? "Cliente",
        acompananteNombre: acomp.nombrePublico,
        acompananteSlug: acomp.slug,
        fechaStr: formatFecha(reserva.fechaHora),
        idioma: cliente.idioma ?? undefined,
      });
    }

    // Push de confirmación (efectivo/legacy): mismo mensaje que el webhook.
    const p = pushStrings[isLocale(cliente.idioma) ? cliente.idioma : "es"];
    enviarPushAPerfil(reserva.clienteId, {
      title: p.confirmadaTitle,
      body: p.confirmadaBody({
        acompananteNombre: acomp.nombrePublico,
        fechaStr: fechaHoraMadrid(reserva.fechaHora),
      }),
      url: "/cliente/reservas",
      tag: `reserva-${reservaId}`,
    }).catch((e) => console.error("push confirmación (efectivo):", e));
  }

  revalidatePath("/acompanante/reservas");
}

export async function rechazarReserva(formData: FormData): Promise<void> {
  const user = await getSessionUser();
  if (!user) redirect("/auth/login");

  const reservaId = formData.get("reserva_id") as string;
  const acompananteId = await getMiAcompananteId(user.id);
  if (!acompananteId) {
    revalidatePath("/acompanante/reservas");
    return;
  }

  const [acomp] = await db
    .select({ nombrePublico: acompanantes.nombrePublico, slug: acompanantes.slug })
    .from(acompanantes)
    .where(eq(acompanantes.id, acompananteId))
    .limit(1);

  const [reserva] = await db
    .select({
      clienteId: reservas.clienteId,
      fechaHora: reservas.fechaHora,
      estadoPago: reservas.estadoPago,
      precioTotalCents: reservas.precioTotalCents,
      paymentIntentId: reservas.stripePaymentIntentId,
    })
    .from(reservas)
    .where(and(eq(reservas.id, reservaId), eq(reservas.acompananteId, acompananteId)))
    .limit(1);

  // Transición condicional ANTES de reembolsar: solo pendientes/confirmadas
  // (nunca completadas o ya canceladas) y una sola vez.
  const rechazadas = await db
    .update(reservas)
    .set({ estado: "rechazada", canceladaPor: "acompanante" })
    .where(
      and(
        eq(reservas.id, reservaId),
        eq(reservas.acompananteId, acompananteId),
        inArray(reservas.estado, ["pendiente", "confirmada"])
      )
    )
    .returning({ id: reservas.id });
  if (rechazadas.length === 0) {
    revalidatePath("/acompanante/reservas");
    return;
  }

  // Gestión ya pagada ⇒ reembolso íntegro automático. Si el reembolso falla,
  // la reserva queda «pagada» para la cola de /admin/reservas.
  if (reserva?.estadoPago === "pagada" && reserva.paymentIntentId) {
    try {
      const refund = await getStripe().refunds.create(
        {
          payment_intent: reserva.paymentIntentId,
          amount: reserva.precioTotalCents ?? 0,
        },
        { idempotencyKey: `rechazo-${reservaId}` }
      );
      await db
        .update(reservas)
        .set({
          estadoPago: "reembolsada",
          reembolsoCents: reserva.precioTotalCents ?? 0,
          stripeRefundId: refund.id,
        })
        .where(and(eq(reservas.id, reservaId), eq(reservas.estadoPago, "pagada")));
    } catch (e) {
      console.error("rechazarReserva: reembolso fallido:", e);
    }
  }

  if (reserva && acomp) {
    const cliente = await getClienteContacto(reserva.clienteId);
    if (cliente.email) {
      emailReservaRechazada({
        toEmail: cliente.email,
        clienteNombre: cliente.nombre ?? "Cliente",
        acompananteNombre: acomp.nombrePublico,
        acompananteSlug: acomp.slug,
        fechaStr: formatFecha(reserva.fechaHora),
        idioma: cliente.idioma ?? undefined,
      });
    }
  }

  revalidatePath("/acompanante/reservas");
}

export async function completarReserva(formData: FormData): Promise<void> {
  const user = await getSessionUser();
  if (!user) redirect("/auth/login");

  const reservaId = formData.get("reserva_id") as string;
  const acompananteId = await getMiAcompananteId(user.id);
  if (!acompananteId) {
    revalidatePath("/acompanante/reservas");
    return;
  }

  await db
    .update(reservas)
    .set({ estado: "completada" })
    .where(
      and(
        eq(reservas.id, reservaId),
        eq(reservas.acompananteId, acompananteId),
        eq(reservas.estado, "confirmada")
      )
    );

  revalidatePath("/acompanante/reservas");
}

/**
 * Override manual del enlace de videollamada (Meet/Zoom). Acompañante asignado
 * o superadmin. Validación https en el servidor; nunca acepta vacío.
 */
export async function guardarEnlaceVideo(formData: FormData): Promise<void> {
  const user = await getSessionUser();
  if (!user) redirect("/auth/login");

  const reservaId = formData.get("reserva_id") as string;
  const url = ((formData.get("enlace_video") as string) || "").trim();
  const localeRaw = formData.get("locale") as string;
  const locale = isLocale(localeRaw) ? localeRaw : "es";
  const back = localePath(locale, "/acompanante/reservas");

  const [r] = await db
    .select({ acompananteId: reservas.acompananteId, estado: reservas.estado })
    .from(reservas)
    .where(eq(reservas.id, reservaId))
    .limit(1);

  let autorizado = false;
  if (r && (r.estado === "pendiente" || r.estado === "confirmada")) {
    if (user.rol === "superadmin") {
      autorizado = true;
    } else {
      const miId = await getMiAcompananteId(user.id);
      autorizado = !!miId && miId === r.acompananteId;
    }
  }
  if (!autorizado) redirect(back);

  if (!url || !validarEnlaceVideo(url)) redirect(`${back}?video_error=1`);

  await db
    .update(reservas)
    .set({ enlaceVideo: url, enlaceVideoOrigen: "manual" })
    .where(eq(reservas.id, reservaId));

  revalidatePath(back);
  redirect(back);
}
