import Link from "next/link";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth/session";
import { getI18n } from "@/lib/i18n/server";
import { languageName, localePath } from "@/lib/i18n/config";
import { leerEvaluacionFinalHtml, leerGlosario } from "@/lib/formacion/contenido";
import { asegurarInscripcion, faseDe, idiomasDeAcompanante, progresoDe } from "@/lib/formacion/datos";
import { eleccionDeterminista, UNIDADES } from "@/lib/formacion/logica";
import { MarcaCurso, Prose } from "@/components/formacion/Basicos";
import { EvaluacionFinalForm } from "@/components/formacion/Interactivos";

export const metadata = { title: "Evaluación final — Formación | Costa Companion" };

export default async function EvaluacionPage() {
  const user = await requireRole("acompanante");
  const { locale } = await getI18n();
  const insc = await asegurarInscripcion(user.id);
  const fase = faseDe(insc, await progresoDe(user.id));
  if (fase !== "evaluacion") redirect(localePath(locale, "/acompanante/formacion"));

  const todos = UNIDADES.flatMap((u) => leerGlosario(u).map((t) => ({ id: t.id, es: t.es })));
  const terminos = eleccionDeterminista(todos, 10, user.id);
  const idiomas = await idiomasDeAcompanante(user.id);

  return (
    <div className="min-h-screen bg-(--bone)">
      <div className="max-w-4xl mx-auto px-4 py-12 space-y-6">
        <Link href={localePath(locale, "/acompanante/formacion")} className="text-sm text-(--green) hover:underline">
          ← Curso de formación
        </Link>
        <div className="rounded-xl border shadow-sm" style={{ borderColor: "var(--line)", background: "white" }}>
          <MarcaCurso subtitulo="Curso de formación · Evaluación final" />
          <div className="px-5 py-6 sm:px-8 space-y-8">
            <Prose html={leerEvaluacionFinalHtml(false)} />
            <EvaluacionFinalForm
              terminos={terminos}
              idiomasTexto={idiomas.length ? idiomas.map((i) => languageName(i, locale)).join(", ") : "el que elijas"}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
