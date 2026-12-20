import Link from "next/link";
import { notFound } from "next/navigation";
import { localePath, type Locale } from "@/lib/i18n/config";
import { leerDocumentoHtml, listarDocumentos, metaUnidad } from "@/lib/formacion/contenido";
import type { UnidadId } from "@/lib/formacion/logica";
import { BotonEnlace, MarcaCurso, Prose } from "./Basicos";

export function VistaDocumento({
  unidad,
  base,
  basePath,
  locale,
}: {
  unidad: string;
  base: string;
  basePath: string;
  locale: Locale;
}) {
  const meta = metaUnidad(unidad);
  if (!meta) notFound();
  const u = meta.id as UnidadId;
  const html = leerDocumentoHtml(u, base);
  const doc = listarDocumentos(u).find((d) => d.base === base);
  if (!html || !doc) notFound();

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href={localePath(locale, `${basePath}/${u}?tab=documentos`)}
          className="text-sm text-(--green) hover:underline"
        >
          ← {meta.titulo}: documentos
        </Link>
        <BotonEnlace href={`/api/formacion/pdf/${base}`} externo>
          Descargar PDF
        </BotonEnlace>
      </div>
      <div className="rounded-xl border shadow-sm" style={{ borderColor: "var(--line)", background: "white" }}>
        <MarcaCurso subtitulo={`Curso de formación · Unidad ${u} · ${meta.titulo}`} />
        <div className="px-5 py-6 sm:px-8">
          <Prose html={html} />
        </div>
        <p
          className="border-t px-5 py-3 text-xs text-(--ink)/55"
          style={{ borderColor: "var(--line)" }}
        >
          Documento de formación de Costa Companion — sin validez oficial. Datos ficticios. costacompanion.com
        </p>
      </div>
    </div>
  );
}
