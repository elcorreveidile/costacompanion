import { redirect } from "next/navigation";
import QRCode from "qrcode";
import { ROL_SUPERADMIN_PENDIENTE_2FA } from "@/auth.config";
import { getSessionUser } from "@/lib/auth/session";
import { signOut } from "@/lib/auth/actions";
import { estado2fa } from "@/lib/seguridad/dosFactores";
import { otpauthUrl } from "@/lib/seguridad/totp";
import { AltaForm, VerificarForm } from "./Formularios";

export const dynamic = "force-dynamic";

/**
 * Segundo factor del superadmin: verificación (si ya está activo) o alta.
 * Solo en español: es una pantalla exclusiva del superadmin.
 */
export default async function DosFactoresPage({
  searchParams,
}: {
  searchParams: Promise<{ redirect?: string; alta?: string }>;
}) {
  const user = await getSessionUser();
  if (!user) redirect("/auth/login");
  if (user.rol === "superadmin") redirect("/admin");
  if (user.rol !== ROL_SUPERADMIN_PENDIENTE_2FA) redirect("/post-login");

  const params = await searchParams;
  const estado = await estado2fa(user.id);

  let qrSvg: string | null = null;
  if (!estado.activo && estado.altaSecreto) {
    const url = otpauthUrl(user.email ?? "superadmin", "Costa Companion", estado.altaSecreto);
    qrSvg = await QRCode.toString(url, { type: "svg", margin: 1, width: 220 });
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-12">
      <div className="max-w-md w-full">
        <div className="text-center mb-8">
          <h1 className="font-display text-3xl font-semibold text-(--green) mb-2">
            Verificación en dos pasos
          </h1>
          <p className="text-(--ink)">
            {estado.activo
              ? "Introduce el código de tu app de autenticación."
              : "Tu cuenta de administración necesita un segundo factor."}
          </p>
        </div>
        <div className="bg-(--bone-2) rounded-lg p-8 shadow-sm border border-(--line)">
          {estado.activo ? (
            <VerificarForm redirectTo={params.redirect ?? ""} />
          ) : (
            <AltaForm
              qrSvg={qrSvg}
              secreto={estado.altaSecreto}
              enviado={params.alta === "1" && !!estado.altaSecreto}
            />
          )}
        </div>
        <form action={signOut} className="mt-6 text-center">
          <button type="submit" className="text-sm text-(--ink) underline opacity-70 hover:opacity-100">
            Cerrar sesión
          </button>
        </form>
      </div>
    </div>
  );
}
