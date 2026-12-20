import { requireRole } from "@/lib/auth/session";
import { getI18n } from "@/lib/i18n/server";
import { VistaDocumento } from "@/components/formacion/VistaDocumento";

export default async function DocumentoPage({
  params,
}: {
  params: Promise<{ unidad: string; doc: string }>;
}) {
  await requireRole("acompanante");
  const { unidad, doc } = await params;
  const { locale } = await getI18n();
  return (
    <div className="min-h-screen bg-(--bone)">
      <div className="max-w-4xl mx-auto px-4 py-12">
        <VistaDocumento unidad={unidad} base={doc} basePath="/acompanante/formacion" locale={locale} />
      </div>
    </div>
  );
}
