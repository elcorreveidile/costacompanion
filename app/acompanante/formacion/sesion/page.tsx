import Link from "next/link";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth/session";
import { getI18n } from "@/lib/i18n/server";
import { localePath } from "@/lib/i18n/config";
import { esFormador } from "@/lib/formacion/datos";
import { VistaSesion } from "@/components/formacion/VistaSesion";

/** Guion de la sesión en vivo: solo formadores. */
export default async function SesionFormadorPage() {
  const user = await requireRole("acompanante");
  const { locale } = await getI18n();
  if (!(await esFormador(user.id))) redirect(localePath(locale, "/acompanante/formacion"));
  return (
    <div className="min-h-screen bg-(--bone)">
      <div className="max-w-4xl mx-auto px-4 py-12 space-y-4">
        <Link href={localePath(locale, "/acompanante/formacion/formador")} className="text-sm text-(--green) hover:underline">
          ← Mis alumnos
        </Link>
        <VistaSesion />
      </div>
    </div>
  );
}
