import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth/session";
import { getI18n } from "@/lib/i18n/server";
import { localePath } from "@/lib/i18n/config";
import { metaUnidad } from "@/lib/formacion/contenido";
import {
  asegurarInscripcion,
  esFormador,
  glosarioPersonal,
  idiomasDeAcompanante,
  progresoDe,
} from "@/lib/formacion/datos";
import { pestanaValida, VistaUnidad } from "@/components/formacion/VistaUnidad";

export default async function UnidadPage({
  params,
  searchParams,
}: {
  params: Promise<{ unidad: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const user = await requireRole("acompanante");
  const { unidad } = await params;
  const { tab } = await searchParams;
  const meta = metaUnidad(unidad);
  if (!meta) notFound();
  const { locale } = await getI18n();

  await asegurarInscripcion(user.id);
  const [prog, idiomas, personal, formador] = await Promise.all([
    progresoDe(user.id),
    idiomasDeAcompanante(user.id),
    glosarioPersonal(user.id, meta.id),
    esFormador(user.id),
  ]);

  return (
    <div className="min-h-screen bg-(--bone)">
      <div className="max-w-4xl mx-auto px-4 py-12">
        <Link href={localePath(locale, "/acompanante/formacion")} className="text-sm text-(--green) hover:underline">
          ← Curso de formación
        </Link>
        <p className="mt-3 text-sm text-(--ink)/60">Unidad {meta.id}</p>
        <h1 className="font-display text-3xl font-semibold text-(--green) mb-6">{meta.titulo}</h1>
        <VistaUnidad
          meta={meta}
          pestana={pestanaValida(tab, formador)}
          basePath="/acompanante/formacion"
          locale={locale}
          revisor={formador}
          alumno={{
            progreso: prog.get(meta.id),
            idiomas,
            personal: Object.fromEntries(personal),
          }}
        />
      </div>
    </div>
  );
}
