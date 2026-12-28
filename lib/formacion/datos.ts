import "server-only";
import { and, desc, eq, isNotNull, or, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  acompanantes,
  formacionGlosarioPersonal,
  formacionInscripciones,
  formacionProgreso,
  profiles,
  solicitudesAcompanante,
} from "@/lib/db/schema";
import type { SessionUser } from "@/lib/auth/session";
import { MARCA_LISTA_CURSO } from "./lista";
import { faseCurso, UNIDADES, type FaseCurso } from "./logica";

export type Inscripcion = typeof formacionInscripciones.$inferSelect;
export type Progreso = typeof formacionProgreso.$inferSelect;

/** Inscripción del alumno; la crea la primera vez que entra al curso. */
export async function asegurarInscripcion(profileId: string): Promise<Inscripcion> {
  await db
    .insert(formacionInscripciones)
    .values({ profileId })
    .onConflictDoNothing({ target: formacionInscripciones.profileId });
  const [row] = await db
    .select()
    .from(formacionInscripciones)
    .where(eq(formacionInscripciones.profileId, profileId))
    .limit(1);
  return row;
}

export async function leerInscripcion(profileId: string): Promise<Inscripcion | null> {
  const [row] = await db
    .select()
    .from(formacionInscripciones)
    .where(eq(formacionInscripciones.profileId, profileId))
    .limit(1);
  return row ?? null;
}

export async function progresoDe(profileId: string): Promise<Map<string, Progreso>> {
  const rows = await db
    .select()
    .from(formacionProgreso)
    .where(eq(formacionProgreso.profileId, profileId));
  return new Map(rows.map((r) => [r.unidad, r]));
}

export function unidadesAprobadas(prog: Map<string, Progreso>): number {
  return UNIDADES.filter((u) => !!prog.get(u)?.testAprobadoAt).length;
}

export function faseDe(insc: Inscripcion | null, prog: Map<string, Progreso>): FaseCurso {
  return faseCurso({
    unidadesAprobadas: unidadesAprobadas(prog),
    sesionApta: insc?.sesionApta ?? null,
    evaluacionEnviada: !!insc?.evaluacionEnviadaAt,
    evaluacionApta: insc?.evaluacionApta ?? null,
  });
}

/** Idiomas declarados en la ficha del acompañante (sin el español). */
export async function idiomasDeAcompanante(profileId: string): Promise<string[]> {
  const [row] = await db
    .select({ idiomas: acompanantes.idiomas })
    .from(acompanantes)
    .where(eq(acompanantes.profileId, profileId))
    .limit(1);
  return (row?.idiomas ?? []).filter((i) => i !== "es");
}

export async function glosarioPersonal(
  profileId: string,
  unidad: string
): Promise<Map<string, string>> {
  const rows = await db
    .select({
      terminoId: formacionGlosarioPersonal.terminoId,
      idioma: formacionGlosarioPersonal.idioma,
      texto: formacionGlosarioPersonal.texto,
    })
    .from(formacionGlosarioPersonal)
    .where(
      and(
        eq(formacionGlosarioPersonal.profileId, profileId),
        eq(formacionGlosarioPersonal.unidad, unidad)
      )
    );
  return new Map(rows.map((r) => [`${r.terminoId}:${r.idioma}`, r.texto]));
}

export async function esFormador(profileId: string): Promise<boolean> {
  const [row] = await db
    .select({ f: profiles.esFormador })
    .from(profiles)
    .where(eq(profiles.id, profileId))
    .limit(1);
  return !!row?.f;
}

/**
 * ¿Puede `user` ver y calificar al alumno? Superadmin siempre; un formador
 * solo a los alumnos que tiene asignados.
 */
export async function puedeRevisar(user: SessionUser, alumnoId: string): Promise<boolean> {
  if (user.rol === "superadmin") return true;
  if (user.rol !== "acompanante") return false;
  if (!(await esFormador(user.id))) return false;
  const insc = await leerInscripcion(alumnoId);
  return insc?.formadorId === user.id;
}

export interface FilaAlumno {
  profileId: string;
  nombre: string | null;
  email: string | null;
  esFormador: boolean;
  formadorId: string | null;
  formadorNombre: string | null;
  aprobadas: number;
  inscripcion: Inscripcion;
  fase: FaseCurso;
}

/** Alumnos inscritos; con `formadorId`, solo los de ese formador. */
export async function listarAlumnos(formadorId?: string): Promise<FilaAlumno[]> {
  const formador = sql<string | null>`(select nombre from profiles f where f.id = ${formacionInscripciones.formadorId})`;
  const filas = await db
    .select({
      insc: formacionInscripciones,
      nombre: profiles.nombre,
      email: profiles.email,
      esFormador: profiles.esFormador,
      formadorNombre: formador,
    })
    .from(formacionInscripciones)
    .innerJoin(profiles, eq(profiles.id, formacionInscripciones.profileId))
    .where(formadorId ? eq(formacionInscripciones.formadorId, formadorId) : undefined)
    .orderBy(formacionInscripciones.createdAt);

  const aprobadasRows = await db
    .select({ profileId: formacionProgreso.profileId, n: sql<number>`count(*)::int` })
    .from(formacionProgreso)
    .where(isNotNull(formacionProgreso.testAprobadoAt))
    .groupBy(formacionProgreso.profileId);
  const aprobadas = new Map(aprobadasRows.map((r) => [r.profileId, r.n]));

  return filas.map((f) => {
    const n = aprobadas.get(f.insc.profileId) ?? 0;
    return {
      profileId: f.insc.profileId,
      nombre: f.nombre,
      email: f.email,
      esFormador: f.esFormador,
      formadorId: f.insc.formadorId,
      formadorNombre: f.formadorNombre,
      aprobadas: n,
      inscripcion: f.insc,
      fase: faseCurso({
        unidadesAprobadas: n,
        sesionApta: f.insc.sesionApta,
        evaluacionEnviada: !!f.insc.evaluacionEnviadaAt,
        evaluacionApta: f.insc.evaluacionApta,
      }),
    };
  });
}

/** Perfiles que pueden ser formadores: marcados como tales o superadmin. */
export async function listarFormadores() {
  return db
    .select({ id: profiles.id, nombre: profiles.nombre, email: profiles.email })
    .from(profiles)
    .where(or(eq(profiles.esFormador, true), eq(profiles.rol, "superadmin")))
    .orderBy(profiles.nombre);
}

/** Acompañantes que aún no están inscritos (para inscribirlos desde admin). */
export async function listarAcompanantesSinInscripcion() {
  return db
    .select({ id: profiles.id, nombre: profiles.nombre, email: profiles.email, esFormador: profiles.esFormador })
    .from(profiles)
    .where(
      and(
        eq(profiles.rol, "acompanante"),
        sql`not exists (select 1 from formacion_inscripciones i where i.profile_id = ${profiles.id})`
      )
    )
    .orderBy(profiles.nombre);
}

/** Personas apuntadas a la lista de espera desde /para-acompanantes#curso. */
export async function listarListaCurso() {
  return db
    .select({
      id: solicitudesAcompanante.id,
      nombre: solicitudesAcompanante.nombre,
      email: solicitudesAcompanante.email,
      idiomas: solicitudesAcompanante.idiomas,
      createdAt: solicitudesAcompanante.createdAt,
    })
    .from(solicitudesAcompanante)
    .where(eq(solicitudesAcompanante.mensaje, MARCA_LISTA_CURSO))
    .orderBy(desc(solicitudesAcompanante.createdAt));
}

export async function perfilBasico(profileId: string) {
  const [row] = await db
    .select({ id: profiles.id, nombre: profiles.nombre, email: profiles.email, rol: profiles.rol, esFormador: profiles.esFormador })
    .from(profiles)
    .where(eq(profiles.id, profileId))
    .limit(1);
  return row ?? null;
}
