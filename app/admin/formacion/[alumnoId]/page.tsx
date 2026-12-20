import Link from "next/link";
import { requireRole } from "@/lib/auth/session";
import { getI18n } from "@/lib/i18n/server";
import { localePath } from "@/lib/i18n/config";
import { RevisionAlumno } from "@/components/formacion/RevisionAlumno";

export const dynamic = "force-dynamic";

export default async function AdminRevisionPage({ params }: { params: Promise<{ alumnoId: string }> }) {
  await requireRole("superadmin");
  const { alumnoId } = await params;
  const { locale } = await getI18n();
  return (
    <div className="min-h-screen bg-(--bone)">
      <div className="max-w-4xl mx-auto px-4 py-12 space-y-4">
        <Link href={localePath(locale, "/admin/formacion")} className="text-sm text-(--green) hover:underline">
          ← Curso de formación
        </Link>
        <RevisionAlumno alumnoId={alumnoId} locale={locale} cursoBasePath="/admin/formacion/curso" />
      </div>
    </div>
  );
}
