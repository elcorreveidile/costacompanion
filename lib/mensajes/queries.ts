import "server-only";

import { and, asc, desc, eq, inArray, or } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@/lib/db";
import { mensajes, profiles, acompanantes } from "@/lib/db/schema";

/**
 * Lecturas del chat. NO es un módulo "use server": estas funciones reciben el
 * id de usuario como parámetro y solo deben llamarse desde código de servidor
 * que ya autenticó (rutas /api/mensajes/*). Si fueran server actions, cualquiera
 * podría invocarlas con el id de otra persona y leer sus mensajes.
 */

export interface MensajeDTO {
  id: string;
  emisor_id: string;
  receptor_id: string;
  texto: string;
  leido: boolean;
  created_at: string;
  reserva_id: string | null;
  solicitud_id: string | null;
}

export interface ConversacionDTO {
  otherUserId: string;
  otherUserName: string;
  acompanante: {
    id: string;
    nombre_publico: string;
    foto_url: string | null;
    slug: string;
  } | null;
  ultimoMensaje: string;
  ultimoMensajeFecha: string;
  tieneNoLeidos: boolean;
  reserva_id: string | null;
  solicitud_id: string | null;
  mensajes: MensajeDTO[];
}

/** Conversaciones del usuario, agrupadas por interlocutor. */
export async function getConversaciones(
  usuarioId: string
): Promise<ConversacionDTO[]> {
  const emisorP = alias(profiles, "emisor_p");
  const receptorP = alias(profiles, "receptor_p");

  const rows = await db
    .select({
      id: mensajes.id,
      emisorId: mensajes.emisorId,
      receptorId: mensajes.receptorId,
      texto: mensajes.texto,
      leido: mensajes.leido,
      createdAt: mensajes.createdAt,
      reservaId: mensajes.reservaId,
      solicitudId: mensajes.solicitudId,
      emisorNombre: emisorP.nombre,
      receptorNombre: receptorP.nombre,
    })
    .from(mensajes)
    .leftJoin(emisorP, eq(emisorP.id, mensajes.emisorId))
    .leftJoin(receptorP, eq(receptorP.id, mensajes.receptorId))
    .where(or(eq(mensajes.emisorId, usuarioId), eq(mensajes.receptorId, usuarioId)))
    .orderBy(desc(mensajes.createdAt));

  // Fichas de acompañante de los interlocutores (una sola consulta).
  const otherIds = Array.from(
    new Set(
      rows.map((m) => (m.emisorId === usuarioId ? m.receptorId : m.emisorId))
    )
  );
  const fichas =
    otherIds.length > 0
      ? await db
          .select({
            profileId: acompanantes.profileId,
            id: acompanantes.id,
            nombrePublico: acompanantes.nombrePublico,
            fotoUrl: acompanantes.fotoUrl,
            slug: acompanantes.slug,
          })
          .from(acompanantes)
          .where(inArray(acompanantes.profileId, otherIds))
      : [];
  const fichaPorProfile = new Map(fichas.map((f) => [f.profileId, f]));

  const convs = new Map<string, ConversacionDTO>();
  for (const m of rows) {
    const otherUserId = m.emisorId === usuarioId ? m.receptorId : m.emisorId;
    const otherUserName =
      m.emisorId === usuarioId ? m.receptorNombre : m.emisorNombre;

    const dto: MensajeDTO = {
      id: m.id,
      emisor_id: m.emisorId,
      receptor_id: m.receptorId,
      texto: m.texto,
      leido: m.leido,
      created_at: m.createdAt.toISOString(),
      reserva_id: m.reservaId,
      solicitud_id: m.solicitudId,
    };

    if (!convs.has(otherUserId)) {
      const ficha = fichaPorProfile.get(otherUserId);
      convs.set(otherUserId, {
        otherUserId,
        otherUserName: otherUserName || "Usuario",
        acompanante: ficha
          ? {
              id: ficha.id,
              nombre_publico: ficha.nombrePublico,
              foto_url: ficha.fotoUrl,
              slug: ficha.slug,
            }
          : null,
        ultimoMensaje: m.texto,
        ultimoMensajeFecha: dto.created_at,
        tieneNoLeidos: m.emisorId !== usuarioId && !m.leido,
        reserva_id: m.reservaId,
        solicitud_id: m.solicitudId,
        mensajes: [],
      });
    }
    convs.get(otherUserId)!.mensajes.push(dto);
  }

  return Array.from(convs.values()).sort(
    (a, b) =>
      new Date(b.ultimoMensajeFecha).getTime() -
      new Date(a.ultimoMensajeFecha).getTime()
  );
}

/** Mensajes de una conversación concreta, en orden cronológico. */
export async function getMensajesConversacion(
  usuarioId: string,
  otherUserId: string
): Promise<MensajeDTO[]> {
  const rows = await db
    .select()
    .from(mensajes)
    .where(
      or(
        and(eq(mensajes.emisorId, usuarioId), eq(mensajes.receptorId, otherUserId)),
        and(eq(mensajes.emisorId, otherUserId), eq(mensajes.receptorId, usuarioId))
      )
    )
    .orderBy(asc(mensajes.createdAt));

  return rows.map((m) => ({
    id: m.id,
    emisor_id: m.emisorId,
    receptor_id: m.receptorId,
    texto: m.texto,
    leido: m.leido,
    created_at: m.createdAt.toISOString(),
    reserva_id: m.reservaId,
    solicitud_id: m.solicitudId,
  }));
}
