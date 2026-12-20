import Link from "next/link";
import { localePath, type Locale } from "@/lib/i18n/config";
import { leerGlosario, listarUnidades } from "@/lib/formacion/contenido";
import {
  CRITERIOS_SESION,
  evaluarSesion,
  normalizarPuntuaciones,
  UNIDADES,
} from "@/lib/formacion/logica";
import { faseDe, leerInscripcion, perfilBasico, progresoDe } from "@/lib/formacion/datos";
import { BotonEnlace, Etiqueta, FASE_TEXTO, Tarjeta } from "./Basicos";
import { CalificarEvaluacionForm, RubricaSesionForm } from "./Interactivos";

interface RespuestasEvaluacion {
  parte1?: string[];
  parte2?: { llano?: string; idioma?: string };
  parte3?: { id: string; equivalentes: string; frase: string }[];
}

function fecha(d: Date | null | undefined) {
  return d ? new Date(d).toLocaleDateString("es-ES", { day: "numeric", month: "short", year: "numeric" }) : "—";
}

/** Ficha de un alumno para formador o superadmin. */
export async function RevisionAlumno({
  alumnoId,
  locale,
  cursoBasePath,
}: {
  alumnoId: string;
  locale: Locale;
  /** Dónde ver las unidades (con solucionario). */
  cursoBasePath: string;
}) {
  const [perfil, insc, prog] = await Promise.all([
    perfilBasico(alumnoId),
    leerInscripcion(alumnoId),
    progresoDe(alumnoId),
  ]);
  if (!perfil || !insc) return <p className="text-sm">Alumno no inscrito.</p>;

  const fase = faseDe(insc, prog);
  const unidades = listarUnidades();
  const resp = (insc.evaluacionRespuestas ?? null) as RespuestasEvaluacion | null;
  const terminos = new Map(UNIDADES.flatMap((u) => leerGlosario(u).map((t) => [t.id, t.es] as const)));
  const punt = insc.sesionPuntuaciones ? normalizarPuntuaciones(insc.sesionPuntuaciones as Record<string, unknown>) : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="font-display text-2xl font-semibold text-(--green)">{perfil.nombre ?? perfil.email}</h1>
        <Etiqueta tono={FASE_TEXTO[fase].tono}>{FASE_TEXTO[fase].texto}</Etiqueta>
        {insc.certificadoAt && (
          <BotonEnlace href={`/api/formacion/certificado?alumno=${alumnoId}`} secundario externo>
            Certificado PDF
          </BotonEnlace>
        )}
      </div>

      <Tarjeta>
        <h2 className="font-semibold text-(--green) mb-3">Unidades</h2>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-(--ink)/60">
              <th className="py-1">Unidad</th>
              <th className="py-1">Lección</th>
              <th className="py-1">Test</th>
            </tr>
          </thead>
          <tbody>
            {unidades.map((u) => {
              const p = prog.get(u.id);
              return (
                <tr key={u.id} className="border-t" style={{ borderColor: "var(--line)" }}>
                  <td className="py-1.5">
                    <Link href={localePath(locale, `${cursoBasePath}/${u.id}`)} className="hover:underline text-(--green)">
                      {u.id} · {u.titulo}
                    </Link>
                  </td>
                  <td className="py-1.5">{p?.leidaAt ? "Leída" : "—"}</td>
                  <td className="py-1.5">
                    {p?.testAprobadoAt ? (
                      <Etiqueta tono="ok">{p.testMejorNota}/10</Etiqueta>
                    ) : p?.testIntentos ? (
                      <Etiqueta tono="aviso">{p.testMejorNota ?? 0}/10 · {p.testIntentos} int.</Etiqueta>
                    ) : (
                      "—"
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Tarjeta>

      <Tarjeta>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h2 className="font-semibold text-(--green)">Sesión en vivo</h2>
          <Link href={localePath(locale, `${cursoBasePath}/sesion`)} className="text-sm text-(--terra) hover:underline">
            Guion de la sesión
          </Link>
        </div>
        {punt && (
          <p className="text-sm mb-3">
            Último resultado: <strong>{evaluarSesion(punt).total}/24</strong> ·{" "}
            {insc.sesionApta ? <Etiqueta tono="ok">Apta</Etiqueta> : <Etiqueta tono="error">No apta</Etiqueta>} ·{" "}
            {fecha(insc.sesionEvaluadaAt)}
          </p>
        )}
        <RubricaSesionForm
          alumnoId={alumnoId}
          inicial={punt as Record<string, number> | null}
          notasIniciales={insc.sesionNotas}
        />
        <p className="mt-2 text-xs text-(--ink)/50">
          Criterios: {CRITERIOS_SESION.length}. Al guardar, el alumno ve si la sesión es apta.
        </p>
      </Tarjeta>

      <Tarjeta>
        <h2 className="font-semibold text-(--green) mb-3">Evaluación final</h2>
        {!resp ? (
          <p className="text-sm text-(--ink)/60">Todavía no la ha enviado.</p>
        ) : (
          <div className="space-y-4 text-sm">
            <p className="text-(--ink)/60">Enviada el {fecha(insc.evaluacionEnviadaAt)}</p>
            <div>
              <h3 className="font-semibold">Parte 1 — Caso integrado</h3>
              {(resp.parte1 ?? []).map((r, i) => (
                <div key={i} className="mt-2">
                  <p className="text-(--ink)/60">Pregunta {i + 1}</p>
                  <p className="whitespace-pre-wrap">{r}</p>
                </div>
              ))}
            </div>
            <div>
              <h3 className="font-semibold">Parte 2 — Mediación escrita</h3>
              <p className="text-(--ink)/60 mt-2">En llano</p>
              <p className="whitespace-pre-wrap">{resp.parte2?.llano}</p>
              <p className="text-(--ink)/60 mt-2">En su idioma</p>
              <p className="whitespace-pre-wrap">{resp.parte2?.idioma}</p>
            </div>
            <div>
              <h3 className="font-semibold">Parte 3 — Glosario</h3>
              <ul className="mt-2 space-y-1">
                {(resp.parte3 ?? []).map((t) => (
                  <li key={t.id}>
                    <strong>{terminos.get(t.id) ?? t.id}</strong>: {t.equivalentes || "—"}
                    {t.frase && <span className="text-(--ink)/70"> · «{t.frase}»</span>}
                  </li>
                ))}
              </ul>
            </div>
            {insc.evaluacionCalificadaAt && (
              <p>
                Calificada el {fecha(insc.evaluacionCalificadaAt)}:{" "}
                {insc.evaluacionApta ? <Etiqueta tono="ok">Apto</Etiqueta> : <Etiqueta tono="error">No apto</Etiqueta>}
              </p>
            )}
            <CalificarEvaluacionForm alumnoId={alumnoId} comentarioInicial={insc.evaluacionComentario} />
          </div>
        )}
      </Tarjeta>
    </div>
  );
}
