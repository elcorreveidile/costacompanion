import Link from "next/link";
import { requireRole } from "@/lib/auth/session";
import { getI18n } from "@/lib/i18n/server";
import { languageName, localePath } from "@/lib/i18n/config";
import { listarAcompanantesSinInscripcion, listarAlumnos, listarFormadores, listarListaCurso } from "@/lib/formacion/datos";
import { asignarFormador, inscribirAlumno, marcarFormador } from "@/lib/formacion/actions";
import { BotonEnlace, Tarjeta } from "@/components/formacion/Basicos";
import { TablaAlumnos } from "@/components/formacion/TablaAlumnos";

export const dynamic = "force-dynamic";
export const metadata = { title: "Formación — Admin | Costa Companion" };

const boton = "rounded-md px-3 py-1.5 text-xs font-medium border";

export default async function AdminFormacionPage() {
  await requireRole("superadmin");
  const { locale } = await getI18n();
  const lp = (p: string) => localePath(locale, p);
  const [alumnos, formadores, pendientes, lista] = await Promise.all([
    listarAlumnos(),
    listarFormadores(),
    listarAcompanantesSinInscripcion(),
    listarListaCurso(),
  ]);

  return (
    <div className="min-h-screen bg-(--bone)">
      <div className="max-w-5xl mx-auto px-4 py-12 space-y-6">
        <Link href={lp("/admin")} className="text-sm text-(--green) hover:underline">
          ← Panel
        </Link>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="font-display text-3xl font-semibold text-(--green)">Curso de formación</h1>
          <div className="flex gap-2">
            <BotonEnlace href={lp("/admin/formacion/curso")} secundario>
              Ver el curso
            </BotonEnlace>
            <BotonEnlace href={lp("/admin/formacion/curso/sesion")} secundario>
              Sesión en vivo
            </BotonEnlace>
          </div>
        </div>

        <Tarjeta>
          <h2 className="font-display text-xl font-medium text-(--green) mb-4">Alumnos</h2>
          <TablaAlumnos
            alumnos={alumnos}
            hrefAlumno={(id) => lp(`/admin/formacion/${id}`)}
            extra={(a) => (
              <div className="space-y-2">
                <form action={asignarFormador} className="flex gap-1">
                  <input type="hidden" name="alumnoId" value={a.profileId} />
                  <select
                    name="formadorId"
                    defaultValue={a.formadorId ?? ""}
                    className="rounded-md border px-2 py-1 text-xs bg-white"
                    style={{ borderColor: "var(--line)" }}
                  >
                    <option value="">Sin formador</option>
                    {formadores
                      .filter((f) => f.id !== a.profileId)
                      .map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.nombre ?? f.email}
                        </option>
                      ))}
                  </select>
                  <button className={boton} style={{ borderColor: "var(--line)" }}>
                    Asignar
                  </button>
                </form>
                <form action={marcarFormador}>
                  <input type="hidden" name="profileId" value={a.profileId} />
                  <input type="hidden" name="valor" value={a.esFormador ? "0" : "1"} />
                  <button className={boton} style={{ borderColor: "var(--line)" }}>
                    {a.esFormador ? "Quitar rol de formador" : "Hacer formador"}
                  </button>
                </form>
              </div>
            )}
          />
        </Tarjeta>

        <Tarjeta>
          <h2 className="font-display text-xl font-medium text-(--green) mb-4">Acompañantes sin inscribir</h2>
          {pendientes.length === 0 ? (
            <p className="text-sm text-(--ink)/60">Todos los acompañantes están inscritos.</p>
          ) : (
            <ul className="divide-y" style={{ borderColor: "var(--line)" }}>
              {pendientes.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                  <span>
                    {p.nombre ?? p.email}
                    {p.nombre && p.email && <span className="text-(--ink)/60"> · {p.email}</span>}
                  </span>
                  <span className="flex gap-2">
                    <form action={inscribirAlumno}>
                      <input type="hidden" name="profileId" value={p.id} />
                      <button className={boton} style={{ borderColor: "var(--line)" }}>
                        Inscribir
                      </button>
                    </form>
                    <form action={marcarFormador}>
                      <input type="hidden" name="profileId" value={p.id} />
                      <input type="hidden" name="valor" value={p.esFormador ? "0" : "1"} />
                      <button className={boton} style={{ borderColor: "var(--line)" }}>
                        {p.esFormador ? "Quitar rol de formador" : "Hacer formador"}
                      </button>
                    </form>
                  </span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 text-xs text-(--ink)/60">
            Un acompañante también queda inscrito automáticamente la primera vez que abre Formación en su panel.
          </p>
        </Tarjeta>

        <Tarjeta>
          <h2 className="font-display text-xl font-medium text-(--green) mb-4">Lista del curso ({lista.length})</h2>
          {lista.length === 0 ? (
            <p className="text-sm text-(--ink)/60">Todavía no se ha apuntado nadie desde la web.</p>
          ) : (
            <ul className="divide-y" style={{ borderColor: "var(--line)" }}>
              {lista.map((p) => (
                <li key={p.id} className="flex flex-wrap items-baseline justify-between gap-2 py-2 text-sm">
                  <span>
                    {p.nombre}
                    <span className="text-(--ink)/60"> · {p.email}</span>
                    {p.idiomas.length > 0 && (
                      <span className="block text-xs text-(--ink)/60">
                        {p.idiomas.map((i) => languageName(i, locale)).join(", ")}
                      </span>
                    )}
                  </span>
                  <span className="text-xs text-(--ink)/60">
                    {p.createdAt.toLocaleDateString("es-ES", { timeZone: "Europe/Madrid" })}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Tarjeta>
      </div>
    </div>
  );
}
