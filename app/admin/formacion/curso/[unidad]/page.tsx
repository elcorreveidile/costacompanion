import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth/session";
import { getI18n } from "@/lib/i18n/server";
import { localePath } from "@/lib/i18n/config";
import { metaUnidad } from "@/lib/formacion/contenido";
import { pestanaValida, VistaUnidad } from "@/components/formacion/VistaUnidad";

export default async function AdminUnidadPage({
  params,
  searchParams,
}: {
  params: Promise<{ unidad: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  await requireRole("superadmin");
  const { unidad } = await params;
  const { tab } = await searchParams;
  const meta = metaUnidad(unidad);
  if (!meta) notFound();
  const { locale } = await getI18n();
  return (
    <div className="min-h-screen bg-(--bone)">
      <div className="max-w-4xl mx-auto px-4 py-12">
        <Link href={localePath(locale, "/admin/formacion/curso")} className="text-sm text-(--green) hover:underline">
          ← Contenido del curso
        </Link>
        <p className="mt-3 text-sm text-(--ink)/60">Unidad {meta.id}</p>
        <h1 className="font-display text-3xl font-semibold text-(--green) mb-6">{meta.titulo}</h1>
        <VistaUnidad
          meta={meta}
          pestana={pestanaValida(tab, true)}
          basePath="/admin/formacion/curso"
          locale={locale}
          revisor
        />
      </div>
    </div>
  );
}
