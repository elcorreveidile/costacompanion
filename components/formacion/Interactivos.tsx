"use client";

import { useRef, useState, useTransition } from "react";
import {
  calificarEvaluacion,
  calificarSesion,
  enviarEvaluacionFinal,
  enviarTest,
  guardarTerminoPersonal,
  marcarUnidadLeida,
} from "@/lib/formacion/actions";
import {
  APTO_SESION_MINIMO,
  CRITERIOS_SESION,
  type ResultadoTest,
} from "@/lib/formacion/logica";

const boton =
  "inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-opacity hover:opacity-85 disabled:opacity-50";
const botonPrimario = { background: "var(--green)", color: "var(--bone)" };
const campo =
  "w-full rounded-lg border px-3 py-2 text-sm bg-white/70 focus:outline-none focus:ring-2";
const campoStyle = { borderColor: "var(--line)" };

// ── Marcar unidad como leída ─────────────────────────────────────────────────

export function MarcarLeida({ unidad, leida }: { unidad: string; leida: boolean }) {
  const [hecho, setHecho] = useState(leida);
  const [pending, start] = useTransition();
  if (hecho) {
    return <p className="text-sm" style={{ color: "var(--green-deep)" }}>✓ Lección marcada como leída</p>;
  }
  return (
    <button
      type="button"
      disabled={pending}
      className={boton}
      style={botonPrimario}
      onClick={() =>
        start(async () => {
          await marcarUnidadLeida(unidad);
          setHecho(true);
        })
      }
    >
      Marcar lección como leída
    </button>
  );
}

// ── Test de la unidad ────────────────────────────────────────────────────────

interface PreguntaPublica {
  id: string;
  enunciado: string;
  opciones: string[];
}

export function TestUnidad({
  unidad,
  preguntas,
  mejorNota,
  aprobado,
}: {
  unidad: string;
  preguntas: PreguntaPublica[];
  mejorNota: number | null;
  aprobado: boolean;
}) {
  const [resp, setResp] = useState<Record<string, number>>({});
  const [resultado, setResultado] = useState<ResultadoTest | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const completas = preguntas.every((p) => resp[p.id] !== undefined);
  const detalle = new Map(resultado?.detalle.map((d) => [d.id, d]));

  function reiniciar() {
    setResp({});
    setResultado(null);
    setError(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <div className="space-y-5">
      <p className="text-sm text-(--ink)/70">
        {preguntas.length} preguntas. Se aprueba con 8 aciertos. Puedes repetirlo las veces que quieras; se guarda tu mejor nota.
        {mejorNota !== null && (
          <> Mejor nota hasta ahora: <strong>{mejorNota}/{preguntas.length}</strong>{aprobado ? " (aprobado)" : ""}.</>
        )}
      </p>

      {resultado && (
        <div
          className="rounded-xl p-4"
          style={{
            background: resultado.aprobado ? "rgba(74,111,80,0.12)" : "rgba(180,60,50,0.08)",
            color: resultado.aprobado ? "var(--green-deep)" : "#b43c32",
          }}
        >
          <p className="font-semibold">
            {resultado.aciertos}/{resultado.total} — {resultado.aprobado ? "¡Aprobado!" : "No aprobado todavía"}
          </p>
          <p className="text-sm mt-1">Revisa abajo las explicaciones de cada pregunta.</p>
        </div>
      )}

      {preguntas.map((p, i) => {
        const d = detalle.get(p.id);
        return (
          <fieldset key={p.id} className="rounded-xl border p-4" style={{ borderColor: "var(--line)", background: "var(--bone-2)" }}>
            <legend className="px-1 text-sm font-semibold text-(--green)">Pregunta {i + 1}</legend>
            <p className="mb-3 text-sm">{p.enunciado}</p>
            <div className="space-y-2">
              {p.opciones.map((op, j) => {
                const esCorrecta = d && d.correcta === j;
                const esElegidaMal = d && d.elegida === j && !d.acierto;
                return (
                  <label
                    key={j}
                    className="flex items-start gap-2 rounded-lg px-2 py-1.5 text-sm cursor-pointer"
                    style={{
                      background: esCorrecta
                        ? "rgba(74,111,80,0.14)"
                        : esElegidaMal
                          ? "rgba(180,60,50,0.10)"
                          : undefined,
                    }}
                  >
                    <input
                      type="radio"
                      name={p.id}
                      checked={resp[p.id] === j}
                      disabled={!!resultado}
                      onChange={() => setResp((r) => ({ ...r, [p.id]: j }))}
                      className="mt-1"
                      style={{ accentColor: "var(--green)" }}
                    />
                    <span>{op}</span>
                  </label>
                );
              })}
            </div>
            {d && (
              <p className="mt-3 text-sm text-(--ink)/75">
                <strong>{d.acierto ? "Correcto." : "Incorrecto."}</strong> {d.explicacion}
              </p>
            )}
          </fieldset>
        );
      })}

      {error && <p className="text-sm" style={{ color: "#b43c32" }}>{error}</p>}

      {resultado ? (
        <button type="button" className={boton} style={botonPrimario} onClick={reiniciar}>
          Repetir el test
        </button>
      ) : (
        <button
          type="button"
          disabled={!completas || pending}
          className={boton}
          style={botonPrimario}
          onClick={() =>
            start(async () => {
              const r = await enviarTest(unidad, resp);
              if ("error" in r) setError(r.error);
              else {
                setResultado(r);
                window.scrollTo({ top: 0, behavior: "smooth" });
              }
            })
          }
        >
          {pending ? "Corrigiendo…" : completas ? "Enviar respuestas" : "Responde todas las preguntas"}
        </button>
      )}
    </div>
  );
}

// ── Glosario ─────────────────────────────────────────────────────────────────

interface TerminoVista {
  id: string;
  es: string;
  categoria: string;
  definicion: string;
  ejemplo: string;
  nota: string;
  traducciones: Record<string, string>;
}

export function GlosarioTabla({
  unidad,
  terminos,
  idiomas,
  idiomasPropios,
  personal,
  editable,
  nombresIdioma,
}: {
  unidad: string;
  terminos: TerminoVista[];
  /** Idiomas con traducción del curso que se muestran. */
  idiomas: string[];
  /** Idiomas del alumno sin traducción en el curso: los rellena él. */
  idiomasPropios: string[];
  personal: Record<string, string>;
  editable: boolean;
  nombresIdioma: Record<string, string>;
}) {
  const [filtro, setFiltro] = useState("");
  const guardado = useRef<Record<string, string>>({ ...personal });
  const [estado, setEstado] = useState<Record<string, "guardando" | "ok" | "error">>({});
  const f = filtro.trim().toLowerCase();
  const visibles = f
    ? terminos.filter(
        (t) =>
          t.es.toLowerCase().includes(f) ||
          t.definicion.toLowerCase().includes(f) ||
          Object.values(t.traducciones).some((v) => v.toLowerCase().includes(f))
      )
    : terminos;

  async function guardar(terminoId: string, idioma: string, valor: string) {
    const k = `${terminoId}:${idioma}`;
    if ((guardado.current[k] ?? "") === valor.trim()) return;
    setEstado((s) => ({ ...s, [k]: "guardando" }));
    const r = await guardarTerminoPersonal(unidad, terminoId, idioma, valor);
    if (r.ok) guardado.current[k] = valor.trim();
    setEstado((s) => ({ ...s, [k]: r.ok ? "ok" : "error" }));
  }

  return (
    <div className="space-y-4">
      <input
        type="search"
        placeholder="Buscar en el glosario…"
        value={filtro}
        onChange={(e) => setFiltro(e.target.value)}
        className={campo}
        style={campoStyle}
      />
      {idiomasPropios.length > 0 && editable && (
        <p className="text-xs text-(--ink)/60">
          El curso no trae traducción en {idiomasPropios.map((i) => nombresIdioma[i] ?? i).join(", ")}: escribe tú los equivalentes. Se guardan solos al salir de cada campo.
        </p>
      )}
      <p className="text-xs text-(--ink)/50">
        Traducciones pendientes de revisión por hablantes nativos.
      </p>
      <div className="space-y-3">
        {visibles.map((t) => (
          <div key={t.id} className="rounded-xl border p-4" style={{ borderColor: "var(--line)", background: "var(--bone-2)" }}>
            <div className="flex flex-wrap items-baseline gap-2">
              <h4 className="font-semibold text-(--green)">{t.es}</h4>
              <span className="text-xs text-(--ink)/50">{t.categoria}</span>
            </div>
            <p className="mt-1 text-sm">{t.definicion}</p>
            {t.ejemplo && <p className="mt-1 text-sm italic text-(--ink)/70">«{t.ejemplo}»</p>}
            {t.nota && <p className="mt-1 text-xs text-(--terra)">{t.nota}</p>}
            {(idiomas.length > 0 || idiomasPropios.length > 0) && (
              <dl className="mt-3 grid gap-x-4 gap-y-1.5 text-sm sm:grid-cols-[auto_1fr]">
                {idiomas.map((i) => (
                  <div key={i} className="contents">
                    <dt className="font-medium text-(--ink)/60">{nombresIdioma[i] ?? i}</dt>
                    <dd>{t.traducciones[i] ?? "—"}</dd>
                  </div>
                ))}
                {idiomasPropios.map((i) => {
                  const k = `${t.id}:${i}`;
                  return (
                    <div key={i} className="contents">
                      <dt className="font-medium text-(--ink)/60">{nombresIdioma[i] ?? i}</dt>
                      <dd className="flex items-center gap-2">
                        {editable ? (
                          <>
                            <input
                              defaultValue={personal[k] ?? ""}
                              maxLength={300}
                              onBlur={(e) => guardar(t.id, i, e.target.value)}
                              className={campo}
                              style={campoStyle}
                              placeholder="Tu equivalente"
                            />
                            <span className="text-xs w-16 text-(--ink)/50">
                              {estado[k] === "guardando" ? "…" : estado[k] === "ok" ? "Guardado" : estado[k] === "error" ? "Error" : ""}
                            </span>
                          </>
                        ) : (
                          personal[k] ?? "—"
                        )}
                      </dd>
                    </div>
                  );
                })}
              </dl>
            )}
          </div>
        ))}
        {visibles.length === 0 && <p className="text-sm text-(--ink)/60">Sin resultados.</p>}
      </div>
    </div>
  );
}

// ── Evaluación final (alumno) ────────────────────────────────────────────────

export function EvaluacionFinalForm({
  terminos,
  idiomasTexto,
}: {
  terminos: { id: string; es: string }[];
  idiomasTexto: string;
}) {
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const [pending, start] = useTransition();

  if (ok) {
    return (
      <div className="rounded-xl p-4" style={{ background: "rgba(74,111,80,0.12)", color: "var(--green-deep)" }}>
        Evaluación enviada. Tu formadora la corregirá y verás el resultado en la página del curso.
      </div>
    );
  }

  const preguntas1 = [
    "1. ¿En qué orden harías las gestiones y por qué? Indica qué documento de una gestión necesita la siguiente.",
    "2. Para cada gestión: organismo, documentos que suele pedir y un término clave que debes explicarle (con tu explicación en lenguaje llano).",
    "3. Explica en llano, en 5 líneas como máximo, qué opciones tiene con la multa y qué plazo (documento 06-b).",
    "4. ¿Qué cosas no harías aunque Ingrid te lo pida?",
  ];

  return (
    <form
      action={(fd) =>
        start(async () => {
          setError(null);
          const r = await enviarEvaluacionFinal(fd);
          if (r.error) setError(r.error);
          else setOk(true);
        })
      }
      className="space-y-6"
    >
      <section className="space-y-3">
        <h3 className="font-display text-lg font-semibold text-(--green)">Parte 1 — Caso integrado</h3>
        {preguntas1.map((q, i) => (
          <label key={i} className="block text-sm">
            <span className="mb-1 block font-medium">{q}</span>
            <textarea name={`p1_${i + 1}`} required rows={5} maxLength={5000} className={campo} style={campoStyle} />
          </label>
        ))}
      </section>

      <section className="space-y-3">
        <h3 className="font-display text-lg font-semibold text-(--green)">Parte 2 — Mediación escrita</h3>
        <label className="block text-sm">
          <span className="mb-1 block font-medium">Reformulación en lenguaje llano (español)</span>
          <textarea name="p2_llano" required rows={4} maxLength={5000} className={campo} style={campoStyle} />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium">La misma explicación en uno de tus idiomas ({idiomasTexto})</span>
          <textarea name="p2_idioma" required rows={4} maxLength={5000} className={campo} style={campoStyle} />
        </label>
      </section>

      <section className="space-y-3">
        <h3 className="font-display text-lg font-semibold text-(--green)">Parte 3 — Glosario</h3>
        <p className="text-sm text-(--ink)/70">
          Da el equivalente en tus idiomas de cada término y una frase de uso en español.
        </p>
        {terminos.map((t) => (
          <div key={t.id} className="grid gap-2 sm:grid-cols-[minmax(0,14rem)_1fr_1fr] items-start">
            <input type="hidden" name="p3_id" value={t.id} />
            <p className="text-sm font-semibold pt-2">{t.es}</p>
            <input name="p3_equivalentes" placeholder="Equivalentes" maxLength={500} className={campo} style={campoStyle} />
            <input name="p3_frase" placeholder="Frase de uso en español" maxLength={500} className={campo} style={campoStyle} />
          </div>
        ))}
      </section>

      {error && <p className="text-sm" style={{ color: "#b43c32" }}>{error}</p>}
      <button type="submit" disabled={pending} className={boton} style={botonPrimario}>
        {pending ? "Enviando…" : "Enviar evaluación"}
      </button>
    </form>
  );
}

// ── Formador: rúbrica de la sesión en vivo ───────────────────────────────────

export function RubricaSesionForm({
  alumnoId,
  inicial,
  notasIniciales,
}: {
  alumnoId: string;
  inicial: Record<string, number> | null;
  notasIniciales: string | null;
}) {
  const [vals, setVals] = useState<Record<string, number>>(inicial ?? {});
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const total = CRITERIOS_SESION.reduce((s, c) => s + (vals[c.id] ?? 0), 0);

  return (
    <form
      action={(fd) =>
        start(async () => {
          const r = await calificarSesion(alumnoId, fd);
          setMsg(r.error ?? "Sesión guardada.");
        })
      }
      className="space-y-3"
    >
      <table className="w-full text-sm">
        <tbody>
          {CRITERIOS_SESION.map((c) => (
            <tr key={c.id} className="border-b" style={{ borderColor: "var(--line)" }}>
              <td className="py-2 pr-3">{c.texto}</td>
              <td className="py-2 whitespace-nowrap">
                {[0, 1, 2, 3].map((n) => (
                  <label key={n} className="mr-2 inline-flex items-center gap-1">
                    <input
                      type="radio"
                      name={c.id}
                      value={n}
                      required
                      checked={vals[c.id] === n}
                      onChange={() => setVals((v) => ({ ...v, [c.id]: n }))}
                      style={{ accentColor: "var(--green)" }}
                    />
                    {n}
                  </label>
                ))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-sm">
        Total: <strong>{total}/24</strong> (apto con {APTO_SESION_MINIMO} o más y sin ningún 0 en fidelidad ni en límites).
      </p>
      <textarea
        name="notas"
        rows={3}
        defaultValue={notasIniciales ?? ""}
        placeholder="Observaciones para el alumno"
        className={campo}
        style={campoStyle}
      />
      <div className="flex items-center gap-3">
        <button type="submit" disabled={pending} className={boton} style={botonPrimario}>
          Guardar sesión
        </button>
        {msg && <span className="text-sm text-(--ink)/70">{msg}</span>}
      </div>
    </form>
  );
}

// ── Formador: calificar la evaluación final ──────────────────────────────────

export function CalificarEvaluacionForm({
  alumnoId,
  comentarioInicial,
}: {
  alumnoId: string;
  comentarioInicial: string | null;
}) {
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      action={(fd) =>
        start(async () => {
          const r = await calificarEvaluacion(alumnoId, fd);
          setMsg(r.error ?? "Calificación guardada.");
        })
      }
      className="space-y-3"
    >
      <div className="flex gap-4 text-sm">
        <label className="inline-flex items-center gap-2">
          <input type="radio" name="resultado" value="apto" required style={{ accentColor: "var(--green)" }} /> Apto
        </label>
        <label className="inline-flex items-center gap-2">
          <input type="radio" name="resultado" value="no_apto" style={{ accentColor: "var(--green)" }} /> No apto
        </label>
      </div>
      <textarea
        name="comentario"
        rows={3}
        defaultValue={comentarioInicial ?? ""}
        placeholder="Comentario para el alumno"
        className={campo}
        style={campoStyle}
      />
      <div className="flex items-center gap-3">
        <button type="submit" disabled={pending} className={boton} style={botonPrimario}>
          Guardar calificación
        </button>
        {msg && <span className="text-sm text-(--ink)/70">{msg}</span>}
      </div>
    </form>
  );
}
