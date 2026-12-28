"use server";

import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { solicitudesAcompanante } from "@/lib/db/schema";
import { MARCA_LISTA_CURSO } from "@/lib/formacion/lista";
import { permitirPorIp } from "@/lib/seguridad/rateLimit";

export async function enviarSolicitudAcompanante(
  formData: FormData
): Promise<{ error?: string }> {
  const nombre = (formData.get("nombre") as string | null)?.trim() ?? "";
  const email = (formData.get("email") as string | null)?.trim() ?? "";
  const telefono = (formData.get("telefono") as string | null)?.trim() || null;
  const zona = (formData.get("zona") as string | null)?.trim() || null;
  const mensaje = (formData.get("mensaje") as string | null)?.trim() || null;
  const idiomas = formData.getAll("idioma").map(String).filter(Boolean);

  if (!nombre) return { error: "El nombre es obligatorio." };
  if (!email || !email.includes("@")) return { error: "El email no es válido." };
  if (nombre.length > 150 || email.length > 200 || (mensaje?.length ?? 0) > 5000) {
    return { error: "Algún campo es demasiado largo." };
  }
  // Formulario público: límite por IP.
  if (!(await permitirPorIp("solicitud-acompanante", 5, 60 * 60))) {
    return { error: "Demasiadas solicitudes. Inténtalo más tarde." };
  }

  try {
    await db
      .insert(solicitudesAcompanante)
      .values({ nombre, email, telefono, idiomas, zona, mensaje });
  } catch (e) {
    console.error("enviarSolicitudAcompanante:", e);
    return { error: "No se pudo enviar la solicitud. Inténtalo de nuevo." };
  }
  return {};
}

/** Apunta a la lista de espera del curso. Repetir el mismo email no duplica. */
export async function apuntarseListaCurso(
  formData: FormData
): Promise<{ error?: string }> {
  const nombre = (formData.get("nombre") as string | null)?.trim() ?? "";
  const email = (formData.get("email") as string | null)?.trim().toLowerCase() ?? "";
  const idiomas = formData.getAll("idioma").map(String).filter(Boolean);

  if (!nombre) return { error: "El nombre es obligatorio." };
  if (!email || !email.includes("@")) return { error: "El email no es válido." };
  if (nombre.length > 150 || email.length > 200 || idiomas.length > 20 || idiomas.some((i) => i.length > 10)) {
    return { error: "Algún campo es demasiado largo." };
  }
  if (!(await permitirPorIp("lista-curso", 5, 60 * 60))) {
    return { error: "Demasiadas solicitudes. Inténtalo más tarde." };
  }

  try {
    const [ya] = await db
      .select({ id: solicitudesAcompanante.id })
      .from(solicitudesAcompanante)
      .where(and(eq(solicitudesAcompanante.email, email), eq(solicitudesAcompanante.mensaje, MARCA_LISTA_CURSO)))
      .limit(1);
    if (!ya) {
      await db
        .insert(solicitudesAcompanante)
        .values({ nombre, email, idiomas, mensaje: MARCA_LISTA_CURSO });
    }
  } catch (e) {
    console.error("apuntarseListaCurso:", e);
    return { error: "No se pudo enviar. Inténtalo de nuevo." };
  }
  return {};
}
