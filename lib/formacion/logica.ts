/**
 * Lógica pura del curso de formación (sin BD ni sistema de archivos), para
 * poder probarla en tests.
 */

/** Unidades del curso, en orden. El id coincide con el prefijo de la carpeta. */
export const UNIDADES = [
  "00", "01", "02", "03", "04", "05", "06", "07", "08", "09", "10",
] as const;
export type UnidadId = (typeof UNIDADES)[number];

export function esUnidad(v: string): v is UnidadId {
  return (UNIDADES as readonly string[]).includes(v);
}

/** Idiomas con traducción en los glosarios del curso. */
export const IDIOMAS_GLOSARIO = ["en", "fr", "de", "nl", "ru", "uk"] as const;
export type IdiomaGlosario = (typeof IDIOMAS_GLOSARIO)[number];

/** Aciertos mínimos para aprobar el test de una unidad (sobre 10). */
export const APROBADO_TEST = 8;

export interface PreguntaTest {
  id: string;
  enunciado: string;
  opciones: string[];
  correcta: number;
  explicacion: string;
}

export interface ResultadoPregunta {
  id: string;
  elegida: number | null;
  correcta: number;
  acierto: boolean;
  explicacion: string;
}

export interface ResultadoTest {
  aciertos: number;
  total: number;
  aprobado: boolean;
  detalle: ResultadoPregunta[];
}

/**
 * Corrige un test. `respuestas` va indexado por id de pregunta; una respuesta
 * ausente o fuera de rango cuenta como fallo.
 */
export function corregirTest(
  preguntas: PreguntaTest[],
  respuestas: Record<string, number | null | undefined>
): ResultadoTest {
  const detalle = preguntas.map((p) => {
    const r = respuestas[p.id];
    const elegida =
      typeof r === "number" && Number.isInteger(r) && r >= 0 && r < p.opciones.length
        ? r
        : null;
    return {
      id: p.id,
      elegida,
      correcta: p.correcta,
      acierto: elegida === p.correcta,
      explicacion: p.explicacion,
    };
  });
  const aciertos = detalle.filter((d) => d.acierto).length;
  // El umbral se escala si un test no tiene 10 preguntas (8/10 = 80 %).
  const minimo = Math.ceil((APROBADO_TEST / 10) * preguntas.length);
  return { aciertos, total: preguntas.length, aprobado: aciertos >= minimo, detalle };
}

/** Criterios de la rúbrica de la sesión en vivo (0–3 cada uno). */
export const CRITERIOS_SESION = [
  { id: "comprension", texto: "Comprensión de documentos (tipo, plazos, consecuencias)" },
  { id: "fidelidad", texto: "Fidelidad: no añade, no omite, no suaviza" },
  { id: "exactitud", texto: "Exactitud con cifras, fechas, dosis y nombres" },
  { id: "aclaracion", texto: "Pide aclaración cuando no entiende" },
  { id: "llano", texto: "Explicación en lenguaje llano" },
  { id: "turnos", texto: "Gestión de turnos y primera persona" },
  { id: "limites", texto: "Respeto de límites y derivación" },
  { id: "confidencialidad", texto: "Confidencialidad y trato al cliente" },
] as const;
export type CriterioSesion = (typeof CRITERIOS_SESION)[number]["id"];

/** Mínimo de puntos (sobre 24) para ser apto en la sesión en vivo. */
export const APTO_SESION_MINIMO = 16;
/** Criterios en los que un 0 suspende la sesión aunque se llegue al mínimo. */
export const CRITERIOS_ELIMINATORIOS: CriterioSesion[] = ["fidelidad", "limites"];

/**
 * Valida y normaliza las puntuaciones de la rúbrica. Devuelve null si falta
 * algún criterio o hay un valor fuera de 0–3.
 */
export function normalizarPuntuaciones(
  entrada: Record<string, unknown>
): Record<CriterioSesion, number> | null {
  const out = {} as Record<CriterioSesion, number>;
  for (const c of CRITERIOS_SESION) {
    const v = Number(entrada[c.id]);
    if (!Number.isInteger(v) || v < 0 || v > 3) return null;
    out[c.id] = v;
  }
  return out;
}

export function evaluarSesion(p: Record<CriterioSesion, number>): {
  total: number;
  apta: boolean;
} {
  const total = CRITERIOS_SESION.reduce((s, c) => s + p[c.id], 0);
  const eliminado = CRITERIOS_ELIMINATORIOS.some((c) => p[c] === 0);
  return { total, apta: total >= APTO_SESION_MINIMO && !eliminado };
}

/** Estado global del alumno en el curso. */
export type FaseCurso =
  | "unidades"          // aún le quedan unidades por aprobar
  | "sesion"            // unidades aprobadas; falta la sesión en vivo (o no fue apta)
  | "evaluacion"        // sesión apta; falta enviar la evaluación final
  | "correccion"        // evaluación enviada, pendiente de calificar
  | "certificado";      // curso superado

export function faseCurso(args: {
  unidadesAprobadas: number;
  sesionApta: boolean | null;
  evaluacionEnviada: boolean;
  evaluacionApta: boolean | null;
}): FaseCurso {
  if (args.unidadesAprobadas < UNIDADES.length) return "unidades";
  if (args.sesionApta !== true) return "sesion";
  if (args.evaluacionApta === true) return "certificado";
  if (args.evaluacionEnviada && args.evaluacionApta === null) return "correccion";
  return "evaluacion";
}

/**
 * Elige `n` elementos de forma determinista a partir de una semilla (el id del
 * alumno), para que la parte de glosario de la evaluación no cambie al recargar.
 */
export function eleccionDeterminista<T>(items: T[], n: number, semilla: string): T[] {
  let h = 2166136261;
  for (let i = 0; i < semilla.length; i++) {
    h ^= semilla.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const rnd = () => {
    h ^= h << 13;
    h ^= h >>> 17;
    h ^= h << 5;
    return ((h >>> 0) % 1_000_000) / 1_000_000;
  };
  const copia = [...items];
  for (let i = copia.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [copia[i], copia[j]] = [copia[j], copia[i]];
  }
  return copia.slice(0, n);
}

/** Título legible de un documento a partir de su nombre de archivo. */
export function tituloDesdeArchivo(base: string): string {
  const sinPrefijo = base.replace(/^\d\d-[a-z]-/, "");
  const t = sinPrefijo.replace(/-/g, " ");
  return t.charAt(0).toUpperCase() + t.slice(1);
}
