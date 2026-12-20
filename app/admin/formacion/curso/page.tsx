import Link from "next/link";
import { requireRole } from "@/lib/auth/session";
import { getI18n } from "@/lib/i18n/server";
import { localePath } from "@/lib/i18n/config";
import { listarUnidades } from "@/lib/formacion/contenido";
import { Tarjeta } from "@/components/formacion/Basicos";

export default async function AdminCursoPage() {
  await requireRole("superadmin");
  const { locale } = await getI18n();
  const lp = (p: string) => localePath(locale, p);
  const unidades = listarUnidades();
  const horas = unidades.reduce((s, u) => s + u.horas, 0);
  return (
    <div className="min-h-screen bg-(--bone)">
      <div className="max-w-4xl mx-auto px-4 py-12 space-y-6">
        <Link href={lp("/admin/formacion")} className="text-sm text-(--green) hover:underline">
          ← Curso de formación
        </Link>
        <h1 className="font-display text-3xl font-semibold text-(--green)">Contenido del curso</h1>
        <p className="text-sm text-(--ink)/70">
          {unidades.length} unidades · {horas} h online + sesión en vivo (2 h) + evaluación final (1 h). Vista de
          revisor: incluye solucionarios y respuestas.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          {unidades.map((u) => (
            <Link key={u.id} href={lp(`/admin/formacion/curso/${u.id}`)}>
              <Tarjeta className="h-full hover:border-(--green)">
                <p className="text-xs text-(--ink)/60">
                  Unidad {u.id} · {u.horas} h
                </p>
                <p className="font-medium text-(--green)">{u.titulo}</p>
              </Tarjeta>
            </Link>
          ))}
          <Link href={lp("/admin/formacion/curso/sesion")}>
            <Tarjeta className="h-full hover:border-(--green)">
              <p className="text-xs text-(--ink)/60">Formadores</p>
              <p className="font-medium text-(--green)">Sesión en vivo y evaluación final</p>
            </Tarjeta>
          </Link>
        </div>
      </div>
    </div>
  );
}
