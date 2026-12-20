"use server";

import { revalidatePath } from "next/cache";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  formacionGlosarioPersonal,
  formacionInscripciones,
  formacionProgreso,
  profiles,
} from "@/lib/db/schema";
import { getSessionUser, type SessionUser } from "@/lib/auth/session";
import { leerGlosario, leerTest } from "./contenido";
import {
  asegurarInscripcion,
  faseDe,
  leerInscripcion,
  perfilBasico,
  progresoDe,
  puedeRevisar,
} from "./datos";
import {
  corregirTest,
  esUnidad,
  evaluarSesion,
  normalizarPuntuaciones,
  type ResultadoTest,
} from "./logica";

const MAX_TEXTO = 5000;

async function alumnoActual(): Promise<SessionUser | null> {
  const user = await getSessionUser();
  return user?.rol === "acompanante" ? user : null;
}

function texto(fd: FormData, k: string, max = MAX_TEXTO): string {
  return String(fd.get(k) ?? "").trim().slice(0, max);
}

// ── Alumno ───────────────────────────────────────────────────────────────────

export async function marcarUnidadLeida(unidad: string): Promise<void> {
  const user = await alumnoActual();
  if (!user || !esUnidad(unidad)) return;
  await asegurarInscripcion(user.id);
  await db
    .insert(formacionProgreso)
    .values({ profileId: user.id, unidad, leidaAt: new Date() })
    .onConflictDoUpdate({
      target: [formacionProgreso.profileId, formacionProgreso.unidad],
      set: { leidaAt: sql`coalesce(${formacionProgreso.leidaAt}, now())`, updatedAt: new Date() },
    });
  revalidatePath("/acompanante/formacion");
}

export async function enviarTest(
  unidad: string,
  respuestas: Record<string, number>
): Promise<ResultadoTest | { error: string }> {
  const user = await alumnoActual();
  if (!user) return { error: "Sesión no válida." };
  if (!esUnidad(unidad)) return { error: "Unidad no válida." };
  await asegurarInscripcion(user.id);

  const r = corregirTest(leerTest(unidad), respuestas ?? {});
  await db
    .insert(formacionProgreso)
    .values({
      profileId: user.id,
      unidad,
      testMejorNota: r.aciertos,
      testIntentos: 1,
      testAprobadoAt: r.aprobado ? new Date() : null,
    })
    .onConflictDoUpdate({
      target: [formacionProgreso.profileId, formacionProgreso.unidad],
      set: {
        testMejorNota: sql`greatest(coalesce(${formacionProgreso.testMejorNota}, 0), ${r.aciertos})`,
        testIntentos: sql`${formacionProgreso.testIntentos} + 1`,
        testAprobadoAt: r.aprobado
          ? sql`coalesce(${formacionProgreso.testAprobadoAt}, now())`
          : sql`${formacionProgreso.testAprobadoAt}`,
        updatedAt: new Date(),
      },
    });
  revalidatePath("/acompanante/formacion");
  return r;
}

export async function guardarTerminoPersonal(
  unidad: string,
  terminoId: string,
  idioma: string,
  valor: string
): Promise<{ ok?: true; error?: string }> {
  const user = await alumnoActual();
  if (!user) return { error: "Sesión no válida." };
  if (!esUnidad(unidad)) return { error: "Unidad no válida." };
  if (!/^[a-z]{2,3}$/.test(idioma)) return { error: "Idioma no válido." };
  if (!leerGlosario(unidad).some((t) => t.id === terminoId)) return { error: "Término no válido." };
  const v = String(valor ?? "").trim().slice(0, 300);

  if (!v) {
    await db
      .delete(formacionGlosarioPersonal)
      .where(
        and(
          eq(formacionGlosarioPersonal.profileId, user.id),
          eq(formacionGlosarioPersonal.unidad, unidad),
          eq(formacionGlosarioPersonal.terminoId, terminoId),
          eq(formacionGlosarioPersonal.idioma, idioma)
        )
      );
    return { ok: true };
  }
  await db
    .insert(formacionGlosarioPersonal)
    .values({ profileId: user.id, unidad, terminoId, idioma, texto: v })
    .onConflictDoUpdate({
      target: [
        formacionGlosarioPersonal.profileId,
        formacionGlosarioPersonal.unidad,
        formacionGlosarioPersonal.terminoId,
        formacionGlosarioPersonal.idioma,
      ],
      set: { texto: v, updatedAt: new Date() },
    });
  return { ok: true };
}

export async function enviarEvaluacionFinal(
  formData: FormData
): Promise<{ ok?: true; error?: string }> {
  const user = await alumnoActual();
  if (!user) return { error: "Sesión no válida." };
  const insc = await asegurarInscripcion(user.id);
  const fase = faseDe(insc, await progresoDe(user.id));
  if (fase !== "evaluacion") {
    return { error: "La evaluación final no está disponible en este momento." };
  }

  const parte1 = [1, 2, 3, 4].map((i) => texto(formData, `p1_${i}`));
  const parte2 = { llano: texto(formData, "p2_llano"), idioma: texto(formData, "p2_idioma") };
  const terminos = formData.getAll("p3_id").map(String).slice(0, 10);
  const parte3 = terminos.map((id, i) => ({
    id,
    equivalentes: String(formData.getAll("p3_equivalentes")[i] ?? "").trim().slice(0, 500),
    frase: String(formData.getAll("p3_frase")[i] ?? "").trim().slice(0, 500),
  }));
  if (parte1.some((p) => !p) || !parte2.llano || !parte2.idioma) {
    return { error: "Responde a todas las preguntas de las partes 1 y 2." };
  }

  await db
    .update(formacionInscripciones)
    .set({
      evaluacionRespuestas: { parte1, parte2, parte3 },
      evaluacionEnviadaAt: new Date(),
      evaluacionApta: null,
      evaluacionComentario: null,
      evaluacionCalificadaAt: null,
    })
    .where(eq(formacionInscripciones.profileId, user.id));
  revalidatePath("/acompanante/formacion");
  return { ok: true };
}

// ── Formador / superadmin ────────────────────────────────────────────────────

function revalidarRevision(alumnoId: string) {
  revalidatePath(`/admin/formacion/${alumnoId}`);
  revalidatePath("/admin/formacion");
  revalidatePath(`/acompanante/formacion/formador/${alumnoId}`);
  revalidatePath("/acompanante/formacion/formador");
}

export async function calificarSesion(
  alumnoId: string,
  formData: FormData
): Promise<{ ok?: true; error?: string }> {
  const user = await getSessionUser();
  if (!user || !(await puedeRevisar(user, alumnoId))) return { error: "Sin permiso." };
  const p = normalizarPuntuaciones(Object.fromEntries(formData.entries()));
  if (!p) return { error: "Puntúa todos los criterios de 0 a 3." };
  const { apta } = evaluarSesion(p);
  await asegurarInscripcion(alumnoId);
  await db
    .update(formacionInscripciones)
    .set({
      sesionPuntuaciones: p,
      sesionNotas: texto(formData, "notas") || null,
      sesionApta: apta,
      sesionEvaluadaAt: new Date(),
    })
    .where(eq(formacionInscripciones.profileId, alumnoId));
  revalidarRevision(alumnoId);
  return { ok: true };
}

export async function calificarEvaluacion(
  alumnoId: string,
  formData: FormData
): Promise<{ ok?: true; error?: string }> {
  const user = await getSessionUser();
  if (!user || !(await puedeRevisar(user, alumnoId))) return { error: "Sin permiso." };
  const insc = await leerInscripcion(alumnoId);
  if (!insc?.evaluacionEnviadaAt) return { error: "El alumno no ha enviado la evaluación." };
  const resultado = String(formData.get("resultado") ?? "");
  if (resultado !== "apto" && resultado !== "no_apto") return { error: "Elige apto o no apto." };
  const apta = resultado === "apto";
  await db
    .update(formacionInscripciones)
    .set({
      evaluacionApta: apta,
      evaluacionComentario: texto(formData, "comentario") || null,
      evaluacionCalificadaAt: new Date(),
      certificadoAt: apta ? sql`coalesce(${formacionInscripciones.certificadoAt}, now())` : null,
    })
    .where(eq(formacionInscripciones.profileId, alumnoId));
  revalidarRevision(alumnoId);
  return { ok: true };
}

// ── Solo superadmin ──────────────────────────────────────────────────────────

async function soloSuperadmin(): Promise<boolean> {
  const user = await getSessionUser();
  return user?.rol === "superadmin";
}

export async function inscribirAlumno(formData: FormData): Promise<void> {
  if (!(await soloSuperadmin())) return;
  const id = String(formData.get("profileId") ?? "");
  const perfil = await perfilBasico(id);
  if (!perfil || perfil.rol !== "acompanante") return;
  await asegurarInscripcion(id);
  revalidatePath("/admin/formacion");
}

export async function asignarFormador(formData: FormData): Promise<void> {
  if (!(await soloSuperadmin())) return;
  const alumnoId = String(formData.get("alumnoId") ?? "");
  const formadorId = String(formData.get("formadorId") ?? "") || null;
  if (formadorId) {
    const f = await perfilBasico(formadorId);
    if (!f || !(f.esFormador || f.rol === "superadmin") || f.id === alumnoId) return;
  }
  await db
    .update(formacionInscripciones)
    .set({ formadorId })
    .where(eq(formacionInscripciones.profileId, alumnoId));
  revalidarRevision(alumnoId);
}

export async function marcarFormador(formData: FormData): Promise<void> {
  if (!(await soloSuperadmin())) return;
  const id = String(formData.get("profileId") ?? "");
  const valor = formData.get("valor") === "1";
  const perfil = await perfilBasico(id);
  if (!perfil || perfil.rol !== "acompanante") return;
  await db.update(profiles).set({ esFormador: valor }).where(eq(profiles.id, id));
  revalidatePath("/admin/formacion");
}
