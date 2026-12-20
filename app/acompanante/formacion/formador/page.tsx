import Link from "next/link";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth/session";
import { getI18n } from "@/lib/i18n/server";
import { localePath } from "@/lib/i18n/config";
import { esFormador, listarAlumnos } from "@/lib/formacion/datos";
import { BotonEnlace, Tarjeta } from "@/components/formacion/Basicos";
import { TablaAlumnos } from "@/components/formacion/TablaAlumnos";

export const metadata = { title: "Mis alumnos — Formación | Costa Companion" };

export default async function FormadorPage() {
  const user = await requireRole("acompanante");
  const { locale } = await getI18n();
  const lp = (p: string) => localePath(locale, p);
  if (!(await esFormador(user.id))) redirect(lp("/acompanante/formacion"));
  const alumnos = await listarAlumnos(user.id);

  return (
    <div className="min-h-screen bg-(--bone)">
      <div className="max-w-4xl mx-auto px-4 py-12 space-y-6">
        <Link href={lp("/acompanante/formacion")} className="text-sm text-(--green) hover:underline">
          ← Curso de formación
        </Link>
        <h1 className="font-display text-3xl font-semibold text-(--green)">Mis alumnos</h1>
        <Tarjeta>
          <TablaAlumnos alumnos={alumnos} hrefAlumno={(id) => lp(`/acompanante/formacion/formador/${id}`)} />
        </Tarjeta>
        <BotonEnlace href={lp("/acompanante/formacion/sesion")} secundario>
          Guion de la sesión en vivo y solucionario de la evaluación
        </BotonEnlace>
      </div>
    </div>
  );
}
