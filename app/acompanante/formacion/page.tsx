import Link from "next/link";
import { requireRole } from "@/lib/auth/session";
import { getI18n } from "@/lib/i18n/server";
import { localePath } from "@/lib/i18n/config";
import { listarUnidades } from "@/lib/formacion/contenido";
import {
  asegurarInscripcion,
  esFormador,
  faseDe,
  perfilBasico,
  progresoDe,
  unidadesAprobadas,
} from "@/lib/formacion/datos";
import { evaluarSesion, normalizarPuntuaciones, UNIDADES } from "@/lib/formacion/logica";
import { BotonEnlace, Etiqueta, FASE_TEXTO, Tarjeta } from "@/components/formacion/Basicos";

export const metadata = { title: "Formación — Acompañante | Costa Companion" };

export default async function FormacionPage() {
  const user = await requireRole("acompanante");
  const { locale } = await getI18n();
  const lp = (p: string) => localePath(locale, p);

  const [insc, prog, formador] = await Promise.all([
    asegurarInscripcion(user.id),
    progresoDe(user.id),
    esFormador(user.id),
  ]);
  const unidades = listarUnidades();
  const aprobadas = unidadesAprobadas(prog);
  const fase = faseDe(insc, prog);
  const horas = unidades.reduce((s, u) => s + u.horas, 0);
  const nombreFormador = insc.formadorId ? (await perfilBasico(insc.formadorId))?.nombre : null;
  const punt = insc.sesionPuntuaciones
    ? normalizarPuntuaciones(insc.sesionPuntuaciones as Record<string, unknown>)
    : null;

  return (
    <div className="min-h-screen bg-(--bone)">
      <div className="max-w-4xl mx-auto px-4 py-12 space-y-6">
        <div>
          <Link href={lp("/acompanante")} className="text-sm text-(--green) hover:underline">← Mi panel</Link>
          <h1 className="font-display text-3xl font-semibold text-(--green) mt-2">Curso de formación</h1>
          <p className="text-(--ink)/70 mt-1">
            Español para fines específicos y mediación para acompañantes lingüísticos. {UNIDADES.length} unidades
            (unas {String(horas).replace(".", ",")} h online), una sesión en vivo con tu formadora y una evaluación final.
          </p>
        </div>

        <Tarjeta>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm text-(--ink)/60">Tu progreso</p>
              <p className="font-display text-2xl text-(--green)">{aprobadas}/{UNIDADES.length} unidades aprobadas</p>
            </div>
            <Etiqueta tono={FASE_TEXTO[fase].tono}>{FASE_TEXTO[fase].texto}</Etiqueta>
          </div>
          <div className="mt-3 h-2 rounded-full" style={{ background: "rgba(43,39,36,0.08)" }}>
            <div
              className="h-2 rounded-full"
              style={{ width: `${(aprobadas / UNIDADES.length) * 100}%`, background: "var(--green)" }}
            />
          </div>
          {formador && (
            <p className="mt-4 text-sm">
              Eres formadora:{" "}
              <Link href={lp("/acompanante/formacion/formador")} className="text-(--terra) hover:underline">
                ver tus alumnos
              </Link>
            </p>
          )}
        </Tarjeta>

        <div className="grid gap-3">
          {unidades.map((u) => {
            const p = prog.get(u.id);
            return (
              <Link
                key={u.id}
                href={lp(`/acompanante/formacion/${u.id}`)}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 transition-opacity hover:opacity-85"
                style={{ background: "var(--bone-2)", borderColor: "var(--line)" }}
              >
                <div>
                  <p className="text-xs text-(--ink)/50">Unidad {u.id} · {String(u.horas).replace(".", ",")} h</p>
                  <p className="font-medium text-(--green)">{u.titulo}</p>
                </div>
                <div className="flex gap-2">
                  {p?.leidaAt && <Etiqueta>Leída</Etiqueta>}
                  {p?.testAprobadoAt ? (
                    <Etiqueta tono="ok">Test {p.testMejorNota}/10</Etiqueta>
                  ) : p?.testIntentos ? (
                    <Etiqueta tono="aviso">Test {p.testMejorNota ?? 0}/10</Etiqueta>
                  ) : (
                    <Etiqueta>Sin empezar</Etiqueta>
                  )}
                </div>
              </Link>
            );
          })}
        </div>

        <Tarjeta>
          <h2 className="font-display text-xl font-semibold text-(--green)">Sesión en vivo</h2>
          <p className="text-sm text-(--ink)/70 mt-1">
            Videollamada de 2 horas con tu formadora: lectura de documentos, simulaciones de ventanilla y consulta médica y dilemas éticos.
            {nombreFormador ? ` Tu formadora: ${nombreFormador}.` : ""}
          </p>
          <div className="mt-3 text-sm">
            {fase === "unidades" && <p>Se abre cuando apruebes las {UNIDADES.length} unidades.</p>}
            {fase === "sesion" && insc.sesionApta === null && (
              <p>Ya puedes hacerla: tu formadora se pondrá en contacto contigo para fijar la fecha.</p>
            )}
            {insc.sesionApta !== null && punt && (
              <div className="space-y-1">
                <p>
                  Resultado: <strong>{evaluarSesion(punt).total}/24</strong>{" "}
                  {insc.sesionApta ? <Etiqueta tono="ok">Apta</Etiqueta> : <Etiqueta tono="error">No apta</Etiqueta>}
                </p>
                {insc.sesionNotas && <p className="whitespace-pre-wrap text-(--ink)/80">{insc.sesionNotas}</p>}
                {!insc.sesionApta && <p>Tu formadora te propondrá una nueva sesión.</p>}
              </div>
            )}
          </div>
        </Tarjeta>

        <Tarjeta>
          <h2 className="font-display text-xl font-semibold text-(--green)">Evaluación final</h2>
          <p className="text-sm text-(--ink)/70 mt-1">
            Caso práctico, mediación escrita y glosario. La corrige tu formadora.
          </p>
          <div className="mt-3 text-sm space-y-2">
            {(fase === "unidades" || fase === "sesion") && <p>Se abre cuando la sesión en vivo sea apta.</p>}
            {fase === "evaluacion" && (
              <>
                {insc.evaluacionApta === false && (
                  <p>
                    <Etiqueta tono="error">No apto</Etiqueta> Puedes enviarla de nuevo.
                    {insc.evaluacionComentario && <span className="block mt-1 whitespace-pre-wrap">{insc.evaluacionComentario}</span>}
                  </p>
                )}
                <BotonEnlace href={lp("/acompanante/formacion/evaluacion")}>Hacer la evaluación final</BotonEnlace>
              </>
            )}
            {fase === "correccion" && <p>Enviada. Pendiente de corrección.</p>}
            {fase === "certificado" && (
              <div className="space-y-2">
                <p>
                  <Etiqueta tono="ok">Apto</Etiqueta> ¡Enhorabuena! Has superado el curso.
                </p>
                {insc.evaluacionComentario && <p className="whitespace-pre-wrap">{insc.evaluacionComentario}</p>}
                <BotonEnlace href="/api/formacion/certificado" externo>Descargar certificado (PDF)</BotonEnlace>
              </div>
            )}
          </div>
        </Tarjeta>
      </div>
    </div>
  );
}
