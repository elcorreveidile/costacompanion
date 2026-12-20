import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth/session";
import { getI18n } from "@/lib/i18n/server";
import { localePath } from "@/lib/i18n/config";
import { puedeRevisar } from "@/lib/formacion/datos";
import { RevisionAlumno } from "@/components/formacion/RevisionAlumno";

export default async function RevisionFormadorPage({ params }: { params: Promise<{ alumnoId: string }> }) {
  const user = await requireRole("acompanante");
  const { alumnoId } = await params;
  if (!(await puedeRevisar(user, alumnoId))) notFound();
  const { locale } = await getI18n();
  return (
    <div className="min-h-screen bg-(--bone)">
      <div className="max-w-4xl mx-auto px-4 py-12 space-y-4">
        <Link href={localePath(locale, "/acompanante/formacion/formador")} className="text-sm text-(--green) hover:underline">
          ← Mis alumnos
        </Link>
        <RevisionAlumno alumnoId={alumnoId} locale={locale} cursoBasePath="/acompanante/formacion" />
      </div>
    </div>
  );
}
