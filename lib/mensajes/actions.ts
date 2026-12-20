"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, or } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  mensajes,
  profiles,
  acompanantes,
  reservas,
  solicitudes,
} from "@/lib/db/schema";
import { getSessionUser } from "@/lib/auth/session";
import { notificarNuevoMensaje } from "@/lib/email";
import { enviarPushAPerfil } from "@/lib/push/send";
import { pushStrings } from "@/lib/push/strings";
import { isLocale } from "@/lib/i18n/config";
import { permitir } from "@/lib/seguridad/rateLimit";

/** Hay al menos un mensaje entre ambos (en cualquier sentido). */
async function existeConversacion(a: string, b: string): Promise<boolean> {
  const [m] = await db
    .select({ id: mensajes.id })
    .from(mensajes)
    .where(
      or(
        and(eq(mensajes.emisorId, a), eq(mensajes.receptorId, b)),
        and(eq(mensajes.emisorId, b), eq(mensajes.receptorId, a))
      )
    )
    .limit(1);
  return !!m;
}

/** Profile del acompañante de una reserva/solicitud (o null). */
async function profileDeAcompanante(acompananteId: string | null): Promise<string | null> {
  if (!acompananteId) return null;
  const [a] = await db
    .select({ profileId: acompanantes.profileId })
    .from(acompanantes)
    .where(eq(acompanantes.id, acompananteId))
    .limit(1);
  return a?.profileId ?? null;
}

/** ¿La reserva une a estos dos usuarios (cliente ↔ acompañante asignado)? */
async function reservaEntre(reservaId: string, a: string, b: string): Promise<boolean> {
  const [r] = await db
    .select({ clienteId: reservas.clienteId, acompananteId: reservas.acompananteId })
    .from(reservas)
    .where(eq(reservas.id, reservaId))
    .limit(1);
  if (!r) return false;
  const acompProfile = await profileDeAcompanante(r.acompananteId);
  return (
    (r.clienteId === a && acompProfile === b) ||
    (r.clienteId === b && acompProfile === a)
  );
}

/** ¿La solicitud une a estos dos usuarios? */
async function solicitudEntre(solicitudId: string, a: string, b: string): Promise<boolean> {
  const [r] = await db
    .select({ clienteId: solicitudes.clienteId, acompananteId: solicitudes.acompananteId })
    .from(solicitudes)
    .where(eq(solicitudes.id, solicitudId))
    .limit(1);
  if (!r) return false;
  const acompProfile = await profileDeAcompanante(r.acompananteId);
  return (
    (r.clienteId === a && acompProfile === b) ||
    (r.clienteId === b && acompProfile === a)
  );
}

/**
 * Aviso al receptor de un mensaje nuevo: push (en su idioma, al panel según
 * su rol) + email si tiene. Best-effort: nunca rompe el envío del mensaje.
 */
async function notificarMensajeNuevo(
  receptor: {
    id: string;
    nombre: string | null;
    email: string | null;
    idioma: string | null;
    rol: string | null;
  },
  emisorId: string
) {
  const [emisor] = await db
    .select({ nombre: profiles.nombre })
    .from(profiles)
    .where(eq(profiles.id, emisorId))
    .limit(1);
  const emisorNombre = emisor?.nombre || "Alguien";
  const p = pushStrings[isLocale(receptor.idioma) ? receptor.idioma : "es"];
  await enviarPushAPerfil(receptor.id, {
    title: p.nuevoMensajeTitle,
    body: p.nuevoMensajeBody({ emisorNombre }),
    url:
      receptor.rol === "acompanante"
        ? "/acompanante/mensajes"
        : "/cliente/mensajes",
    tag: `mensaje-${emisorId}`,
  }).catch((e) => console.error("push mensaje:", e));
  if (receptor.email) {
    await notificarNuevoMensaje({
      receptorEmail: receptor.email,
      receptorNombre: receptor.nombre || "Hola",
      emisorNombre,
      idioma: receptor.idioma || "es",
    }).catch(console.error);
  }
}

/**
 * Envía un mensaje del chat interno. Puede ir ligado a una reserva, una
 * solicitud, o ser directo.
 */
export async function enviarMensaje(
  formData: FormData
): Promise<{ error?: string }> {
  const user = await getSessionUser();
  if (!user) redirect("/auth/login");

  const receptorId = (formData.get("receptor_id") as string | null)?.trim();
  const texto = (formData.get("texto") as string | null)?.trim();
  const reservaId = (formData.get("reserva_id") as string | null)?.trim() || null;
  const solicitudId = (formData.get("solicitud_id") as string | null)?.trim() || null;

  if (!receptorId) return { error: "Destinatario no válido." };
  if (!texto) return { error: "El mensaje no puede estar vacío." };
  if (texto.length > 2000) {
    return { error: "El mensaje es demasiado largo (máximo 2000 caracteres)." };
  }

  if (receptorId === user.id) {
    return { error: "No puedes enviar mensajes a ti mismo." };
  }

  // Anti-spam: 30 mensajes / 10 min por usuario.
  if (!(await permitir(`mensaje:user:${user.id}`, 30, 10 * 60))) {
    return { error: "Has enviado demasiados mensajes. Espera unos minutos." };
  }

  const [receptor] = await db
    .select({
      id: profiles.id,
      nombre: profiles.nombre,
      email: profiles.email,
      idioma: profiles.idiomaPreferido,
      rol: profiles.rol,
    })
    .from(profiles)
    .where(eq(profiles.id, receptorId))
    .limit(1);
  if (!receptor) return { error: "Destinatario no encontrado." };

  // Las referencias a reserva/solicitud solo valen si unen a ambos usuarios.
  const reservaOk = reservaId ? await reservaEntre(reservaId, user.id, receptorId) : false;
  const solicitudOk = solicitudId
    ? await solicitudEntre(solicitudId, user.id, receptorId)
    : false;

  // Destinatarios permitidos: conversación previa, una reserva/solicitud que
  // los una, o envío desde superadmin. Así nadie escribe (ni dispara emails)
  // a usuarios arbitrarios por su id.
  const autorizado =
    user.rol === "superadmin" ||
    reservaOk ||
    solicitudOk ||
    (await existeConversacion(user.id, receptorId));
  if (!autorizado) return { error: "Destinatario no válido." };

  try {
    await db.insert(mensajes).values({
      emisorId: user.id,
      receptorId,
      texto,
      reservaId: reservaOk ? reservaId : null,
      solicitudId: solicitudOk ? solicitudId : null,
    });
  } catch (e) {
    console.error("enviarMensaje:", e);
    return { error: "No se pudo enviar el mensaje." };
  }

  revalidatePath("/cliente/mensajes");
  revalidatePath("/acompanante/mensajes");

  // Push + email al receptor (best-effort, ya en el helper).
  await notificarMensajeNuevo(receptor, user.id);

  return {};
}

/** Marca como leídos los mensajes recibidos de `emisorId`. */
export async function marcarMensajesLeidos(emisorId: string): Promise<void> {
  const user = await getSessionUser();
  if (!user) return;

  await db
    .update(mensajes)
    .set({ leido: true })
    .where(
      and(
        eq(mensajes.emisorId, emisorId),
        eq(mensajes.receptorId, user.id),
        eq(mensajes.leido, false)
      )
    );

  revalidatePath("/cliente/mensajes");
  revalidatePath("/acompanante/mensajes");
}

/** Inicia (o reabre) una conversación con un acompañante desde su ficha. */
export async function iniciarConversacion(
  formData: FormData
): Promise<{ error?: string }> {
  const user = await getSessionUser();
  if (!user) redirect("/auth/login");

  const slug = (formData.get("slug") as string | null)?.trim();
  const mensajeInicial =
    (formData.get("mensaje") as string | null)?.trim() ||
    "Hola, me gustaría consultar algo sobre tus servicios.";

  if (!slug) return { error: "Acompañante no válido." };
  if (mensajeInicial.length > 2000) {
    return { error: "El mensaje es demasiado largo (máximo 2000 caracteres)." };
  }
  if (!(await permitir(`conversacion:user:${user.id}`, 10, 60 * 60))) {
    return { error: "Has iniciado demasiadas conversaciones. Inténtalo más tarde." };
  }

  const [acomp] = await db
    .select({ profileId: acompanantes.profileId })
    .from(acompanantes)
    .where(and(eq(acompanantes.slug, slug), eq(acompanantes.activo, true)))
    .limit(1);
  if (!acomp) return { error: "Acompañante no encontrado." };
  if (acomp.profileId === user.id) {
    return { error: "No puedes enviar mensajes a ti mismo." };
  }

  const [previa] = await db
    .select({ id: mensajes.id })
    .from(mensajes)
    .where(
      or(
        and(eq(mensajes.emisorId, user.id), eq(mensajes.receptorId, acomp.profileId)),
        and(eq(mensajes.emisorId, acomp.profileId), eq(mensajes.receptorId, user.id))
      )
    )
    .limit(1);

  if (!previa) {
    try {
      await db.insert(mensajes).values({
        emisorId: user.id,
        receptorId: acomp.profileId,
        texto: mensajeInicial,
      });
    } catch (e) {
      console.error("iniciarConversacion:", e);
      return { error: "No se pudo iniciar la conversación." };
    }
    revalidatePath("/cliente/mensajes");
    revalidatePath("/acompanante/mensajes");
    revalidatePath(`/${slug}`);

    // Notificar al acompañante (push + email). ANTES del redirect: el
    // redirect lanza NEXT_REDIRECT y abortaría lo que quede pendiente.
    const [receptor] = await db
      .select({
        id: profiles.id,
        nombre: profiles.nombre,
        email: profiles.email,
        idioma: profiles.idiomaPreferido,
        rol: profiles.rol,
      })
      .from(profiles)
      .where(eq(profiles.id, acomp.profileId))
      .limit(1);
    if (receptor) await notificarMensajeNuevo(receptor, user.id);
  }

  redirect("/cliente/mensajes");
}
