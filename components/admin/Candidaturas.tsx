import { and, desc, eq, isNull, ne, or } from "drizzle-orm";
import { db } from "@/lib/db";
import { solicitudesAcompanante } from "@/lib/db/schema";
import { requireRole } from "@/lib/auth/session";
import { languageName, type Locale } from "@/lib/i18n/config";
import { MARCA_LISTA_CURSO } from "@/lib/formacion/lista";
import { marcarCandidaturaLeida } from "@/lib/admin/acompanantes";

type Candidatura = typeof solicitudesAcompanante.$inferSelect;

/** Todo lo que no es la lista del curso (esa se ve en /admin/formacion). */
const esCandidatura = or(
  isNull(solicitudesAcompanante.mensaje),
  ne(solicitudesAcompanante.mensaje, MARCA_LISTA_CURSO)
);

export async function contarCandidaturasSinLeer(): Promise<number> {
  return db.$count(solicitudesAcompanante, and(esCandidatura, eq(solicitudesAcompanante.leida, false)));
}

function Fila({ c, locale }: { c: Candidatura; locale: Locale }) {
  return (
    <li className="flex flex-col gap-2 py-4 text-sm sm:flex-row sm:items-start sm:justify-between sm:gap-6">
      <div className="min-w-0 space-y-1">
        <p className="font-medium text-(--ink)">
          {c.nombre}
          <span className="font-normal text-xs text-(--ink)/60">
            {" · "}
            {c.createdAt.toLocaleDateString("es-ES", { timeZone: "Europe/Madrid" })}
          </span>
        </p>
        <p className="break-words text-(--ink)/70">
          <a href={`mailto:${c.email}`} className="text-(--green) hover:underline">{c.email}</a>
          {c.telefono && <> · {c.telefono}</>}
        </p>
        {(c.idiomas.length > 0 || c.zona) && (
          <p className="text-xs text-(--ink)/60">
            {[c.idiomas.map((i) => languageName(i, locale)).join(", "), c.zona].filter(Boolean).join(" · ")}
          </p>
        )}
        {c.mensaje && <p className="whitespace-pre-line break-words text-(--ink)/80">{c.mensaje}</p>}
      </div>
      <form action={marcarCandidaturaLeida.bind(null, c.id, !c.leida)} className="shrink-0">
        <button
          type="submit"
          className="rounded-md border px-3 py-1.5 text-xs font-medium text-(--ink) transition-opacity hover:opacity-70"
          style={{ borderColor: "var(--line)" }}
        >
          {c.leida ? "Marcar sin leer" : "Marcar leída"}
        </button>
      </form>
    </li>
  );
}

/** Candidaturas que llegan por el formulario «Cómo entrar» de /para-acompanantes. */
export async function Candidaturas({ locale }: { locale: Locale }) {
  await requireRole("superadmin");
  const todas = await db
    .select()
    .from(solicitudesAcompanante)
    .where(esCandidatura)
    .orderBy(desc(solicitudesAcompanante.createdAt));
  const nuevas = todas.filter((c) => !c.leida);
  const leidas = todas.filter((c) => c.leida);

  return (
    <section
      id="candidaturas"
      className="scroll-mt-24 rounded-xl border p-6 mb-8"
      style={{ background: "var(--bone-2)", borderColor: "var(--line)" }}
    >
      <h2 className="font-display text-xl font-medium text-(--green)">Candidaturas sin leer ({nuevas.length})</h2>
      {nuevas.length === 0 ? (
        <p className="mt-2 text-sm text-(--ink)/60">No hay candidaturas nuevas.</p>
      ) : (
        <ul className="mt-2 divide-y divide-(--line)">
          {nuevas.map((c) => <Fila key={c.id} c={c} locale={locale} />)}
        </ul>
      )}
      {leidas.length > 0 && (
        <details className="mt-4">
          <summary className="cursor-pointer text-sm text-(--green)">Leídas ({leidas.length})</summary>
          <ul className="divide-y divide-(--line)">
            {leidas.map((c) => <Fila key={c.id} c={c} locale={locale} />)}
          </ul>
        </details>
      )}
    </section>
  );
}
