import Link from "next/link";
import { localePath, languageName, type Locale } from "@/lib/i18n/config";
import {
  leerEjerciciosHtml,
  leerGlosario,
  leerSolucionarioHtml,
  leerTest,
  leerTestPublico,
  leerUnidadHtml,
  listarDocumentos,
  type MetaUnidad,
} from "@/lib/formacion/contenido";
import { IDIOMAS_GLOSARIO, type UnidadId } from "@/lib/formacion/logica";
import type { Progreso } from "@/lib/formacion/datos";
import { BotonEnlace, Etiqueta, Prose, Tarjeta } from "./Basicos";
import { GlosarioTabla, MarcarLeida, TestUnidad } from "./Interactivos";

export const PESTANAS = [
  { id: "leccion", texto: "Lección" },
  { id: "documentos", texto: "Documentos" },
  { id: "ejercicios", texto: "Ejercicios" },
  { id: "glosario", texto: "Glosario" },
  { id: "test", texto: "Test" },
  { id: "solucionario", texto: "Solucionario" },
] as const;
export type Pestana = (typeof PESTANAS)[number]["id"];

export function pestanaValida(v: string | undefined, revisor: boolean): Pestana {
  const ok = PESTANAS.some((p) => p.id === v) && (v !== "solucionario" || revisor);
  return ok ? (v as Pestana) : "leccion";
}

export function VistaUnidad({
  meta,
  pestana,
  basePath,
  locale,
  revisor,
  alumno,
}: {
  meta: MetaUnidad;
  pestana: Pestana;
  /** Ruta base del curso sin idioma, p. ej. "/acompanante/formacion". */
  basePath: string;
  locale: Locale;
  /** Formador o superadmin: ve solucionario y respuestas del test. */
  revisor: boolean;
  /** Datos del alumno (solo en modo alumno). */
  alumno?: {
    progreso: Progreso | undefined;
    idiomas: string[];
    personal: Record<string, string>;
  };
}) {
  const u = meta.id as UnidadId;
  const lp = (p: string) => localePath(locale, p);
  const pestanas = PESTANAS.filter((p) => p.id !== "solucionario" || revisor);
  const nombres = Object.fromEntries(
    [...IDIOMAS_GLOSARIO, ...(alumno?.idiomas ?? [])].map((c) => [c, languageName(c, locale)])
  );

  return (
    <div>
      <nav className="mb-6 flex flex-wrap gap-2 border-b pb-3" style={{ borderColor: "var(--line)" }}>
        {pestanas.map((p) => {
          const activa = p.id === pestana;
          return (
            <Link
              key={p.id}
              href={lp(`${basePath}/${u}?tab=${p.id}`)}
              className="rounded-lg px-3 py-1.5 text-sm font-medium"
              style={
                activa
                  ? { background: "var(--green)", color: "var(--bone)" }
                  : { color: "var(--green)", background: "var(--bone-2)" }
              }
            >
              {p.texto}
            </Link>
          );
        })}
      </nav>

      {pestana === "leccion" && (
        <div className="space-y-6">
          <Tarjeta>
            <p className="text-sm font-semibold text-(--green) mb-2">Objetivos · {meta.horas} h</p>
            <ul className="list-disc pl-5 space-y-1 text-sm">
              {meta.objetivos.map((o, i) => (
                <li key={i}>{o}</li>
              ))}
            </ul>
          </Tarjeta>
          <Prose html={leerUnidadHtml(u)} />
          {alumno && <MarcarLeida unidad={u} leida={!!alumno.progreso?.leidaAt} />}
        </div>
      )}

      {pestana === "documentos" && (
        <div className="space-y-3">
          <p className="text-sm text-(--ink)/70">
            Documentos recreados para la formación, con datos ficticios y sin validez oficial. Puedes leerlos aquí o descargarlos en PDF.
          </p>
          {listarDocumentos(u).map((d) => (
            <Tarjeta key={d.base} className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs text-(--ink)/50">{d.base.slice(0, 4)}</p>
                <p className="font-medium text-(--green)">{d.titulo}</p>
              </div>
              <div className="flex gap-2">
                <BotonEnlace href={lp(`${basePath}/${u}/documentos/${d.base}`)}>Leer</BotonEnlace>
                <BotonEnlace href={`/api/formacion/pdf/${d.base}`} secundario externo>
                  PDF
                </BotonEnlace>
              </div>
            </Tarjeta>
          ))}
        </div>
      )}

      {pestana === "ejercicios" && (
        <div className="space-y-4">
          <div>
            <BotonEnlace href={`/api/formacion/pdf/${u}-ejercicios`} secundario externo>
              Descargar en PDF
            </BotonEnlace>
          </div>
          <Prose html={leerEjerciciosHtml(u)} />
        </div>
      )}

      {pestana === "solucionario" && revisor && (
        <div className="space-y-4">
          <Etiqueta tono="aviso">Solo para formadores</Etiqueta>
          <Prose html={leerSolucionarioHtml(u)} />
        </div>
      )}

      {pestana === "glosario" &&
        (() => {
          const terminos = leerGlosario(u);
          // Alumno: solo sus idiomas; revisor: todos los del curso.
          const idiomas = alumno
            ? IDIOMAS_GLOSARIO.filter((i) => alumno.idiomas.includes(i))
            : [...IDIOMAS_GLOSARIO];
          const propios = alumno
            ? alumno.idiomas.filter((i) => !(IDIOMAS_GLOSARIO as readonly string[]).includes(i))
            : [];
          // Sin idiomas en la ficha: se muestran todos para no dejarlo vacío.
          const mostrar = alumno && idiomas.length === 0 && propios.length === 0 ? [...IDIOMAS_GLOSARIO] : idiomas;
          return (
            <GlosarioTabla
              unidad={u}
              terminos={terminos}
              idiomas={mostrar}
              idiomasPropios={propios}
              personal={alumno?.personal ?? {}}
              editable={!!alumno}
              nombresIdioma={nombres}
            />
          );
        })()}

      {pestana === "test" &&
        (alumno ? (
          <TestUnidad
            unidad={u}
            preguntas={leerTestPublico(u)}
            mejorNota={alumno.progreso?.testMejorNota ?? null}
            aprobado={!!alumno.progreso?.testAprobadoAt}
          />
        ) : (
          <div className="space-y-4">
            {leerTest(u).map((p, i) => (
              <Tarjeta key={p.id}>
                <p className="text-sm font-semibold text-(--green)">Pregunta {i + 1}</p>
                <p className="text-sm mt-1">{p.enunciado}</p>
                <ol className="mt-2 space-y-1 text-sm list-[upper-alpha] pl-5">
                  {p.opciones.map((o, j) => (
                    <li key={j} style={j === p.correcta ? { color: "var(--green-deep)", fontWeight: 600 } : undefined}>
                      {o}
                    </li>
                  ))}
                </ol>
                <p className="mt-2 text-xs text-(--ink)/70">{p.explicacion}</p>
              </Tarjeta>
            ))}
          </div>
        ))}
    </div>
  );
}
