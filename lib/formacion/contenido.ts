import "server-only";
import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";
import { marked } from "marked";
import {
  UNIDADES,
  esUnidad,
  tituloDesdeArchivo,
  type PreguntaTest,
  type UnidadId,
} from "./logica";

/**
 * Lectura del contenido del curso desde content/formacion/ (Markdown + JSON).
 * El contenido es del propio repositorio (no lo escriben usuarios), así que el
 * HTML generado se considera de confianza.
 */

const RAIZ = path.join(process.cwd(), "content", "formacion");
export const RAIZ_PDF = path.join(RAIZ, "pdf");

const memo = new Map<string, unknown>();
function memoizar<T>(clave: string, fn: () => T): T {
  if (process.env.NODE_ENV !== "production") return fn();
  if (!memo.has(clave)) memo.set(clave, fn());
  return memo.get(clave) as T;
}

export function markdownAHtml(md: string): string {
  return marked.parse(md, { gfm: true, async: false }) as string;
}

function carpetaDe(id: UnidadId): string {
  return memoizar(`carpeta:${id}`, () => {
    const c = fs.readdirSync(RAIZ).find((d) => d.startsWith(`${id}-`));
    if (!c) throw new Error(`Unidad ${id} sin carpeta`);
    return c;
  });
}

export interface MetaUnidad {
  id: UnidadId;
  titulo: string;
  horas: number;
  objetivos: string[];
}

export function listarUnidades(): MetaUnidad[] {
  return memoizar("unidades", () =>
    UNIDADES.map((id) => {
      const raw = fs.readFileSync(path.join(RAIZ, carpetaDe(id), "unidad.md"), "utf8");
      const { data } = matter(raw);
      return {
        id,
        titulo: String(data.titulo ?? `Unidad ${id}`),
        horas: Number(data.horas_online ?? 0),
        objetivos: Array.isArray(data.objetivos) ? data.objetivos.map(String) : [],
      };
    })
  );
}

export function metaUnidad(id: string): MetaUnidad | null {
  if (!esUnidad(id)) return null;
  return listarUnidades().find((u) => u.id === id) ?? null;
}

export function leerUnidadHtml(id: UnidadId): string {
  return memoizar(`unidad:${id}`, () => {
    const raw = fs.readFileSync(path.join(RAIZ, carpetaDe(id), "unidad.md"), "utf8");
    return markdownAHtml(matter(raw).content);
  });
}

export interface DocumentoCurso {
  base: string; // nombre sin extensión, p. ej. "04-a-informe-alta-hospitalaria"
  titulo: string;
}

export function listarDocumentos(id: UnidadId): DocumentoCurso[] {
  return memoizar(`docs:${id}`, () =>
    fs
      .readdirSync(path.join(RAIZ, carpetaDe(id), "documentos"))
      .filter((f) => f.endsWith(".md"))
      .sort()
      .map((f) => {
        const base = f.replace(/\.md$/, "");
        return { base, titulo: tituloDesdeArchivo(base) };
      })
  );
}

export function leerDocumentoHtml(id: UnidadId, base: string): string | null {
  const doc = listarDocumentos(id).find((d) => d.base === base);
  if (!doc) return null;
  return memoizar(`doc:${base}`, () =>
    markdownAHtml(
      fs.readFileSync(path.join(RAIZ, carpetaDe(id), "documentos", `${base}.md`), "utf8")
    )
  );
}

export function leerEjerciciosHtml(id: UnidadId): string {
  return memoizar(`ej:${id}`, () =>
    markdownAHtml(fs.readFileSync(path.join(RAIZ, carpetaDe(id), "ejercicios.md"), "utf8"))
  );
}

/** Solo para formadores y superadmin. */
export function leerSolucionarioHtml(id: UnidadId): string {
  return memoizar(`sol:${id}`, () =>
    markdownAHtml(fs.readFileSync(path.join(RAIZ, carpetaDe(id), "solucionario.md"), "utf8"))
  );
}

export interface TerminoGlosario {
  id: string;
  es: string;
  categoria: string;
  definicion: string;
  ejemplo: string;
  traducciones: Record<string, string>;
  nota: string;
  revisado: boolean;
}

export function leerGlosario(id: UnidadId): TerminoGlosario[] {
  return memoizar(`glos:${id}`, () => {
    const j = JSON.parse(
      fs.readFileSync(path.join(RAIZ, carpetaDe(id), "glosario.json"), "utf8")
    ) as { terminos: TerminoGlosario[] };
    return j.terminos;
  });
}

/** Preguntas con la respuesta correcta: SOLO para uso en el servidor. */
export function leerTest(id: UnidadId): PreguntaTest[] {
  return memoizar(`test:${id}`, () => {
    const j = JSON.parse(
      fs.readFileSync(path.join(RAIZ, carpetaDe(id), "test.json"), "utf8")
    ) as { preguntas: PreguntaTest[] };
    return j.preguntas;
  });
}

/** Preguntas sin respuestas ni explicaciones, para enviar al navegador. */
export function leerTestPublico(id: UnidadId) {
  return leerTest(id).map((p) => ({ id: p.id, enunciado: p.enunciado, opciones: p.opciones }));
}

function leerSesion(archivo: string) {
  const raw = fs.readFileSync(path.join(RAIZ, "sesion-en-vivo", archivo), "utf8");
  return matter(raw).content;
}

/** Guion completo de la sesión en vivo (formadora). */
export function leerGuionSesionHtml(): string {
  return memoizar("guion", () => markdownAHtml(leerSesion("guion-sesion.md")));
}

/** Evaluación final. `conSolucionario` solo para formadora y superadmin. */
export function leerEvaluacionFinalHtml(conSolucionario: boolean): string {
  return memoizar(`eval:${conSolucionario}`, () => {
    const md = leerSesion("evaluacion-final.md");
    const corte = md.indexOf("## Solucionario");
    return markdownAHtml(conSolucionario || corte < 0 ? md : md.slice(0, corte));
  });
}

/** Ruta absoluta de un PDF generado, o null si no existe. */
export function rutaPdf(nombre: string): string | null {
  if (!/^[0-9a-z-]+$/.test(nombre)) return null;
  const p = path.join(RAIZ_PDF, `${nombre}.pdf`);
  return fs.existsSync(p) ? p : null;
}

/**
 * Muestra pública del curso (/para-acompanantes/muestra): copia revisada de la
 * unidad 07, sin las notas internas ni los puntos pendientes de verificar.
 */
export function leerMuestra(): { secciones: { titulo: string; html: string }[]; cartaHtml: string } {
  return memoizar("muestra", () => {
    const leer = (f: string) => fs.readFileSync(path.join(RAIZ, "muestra", f), "utf8");
    const secciones = leer("leccion.md")
      .split(/^## /m)
      .slice(1)
      .map((s) => {
        const corte = s.indexOf("\n");
        return { titulo: s.slice(0, corte).trim(), html: markdownAHtml(s.slice(corte)) };
      });
    return { secciones, cartaHtml: markdownAHtml(leer("documentos/propuesta-liquidacion.md")) };
  });
}
