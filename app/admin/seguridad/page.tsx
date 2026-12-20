import { getSessionUser } from "@/lib/auth/session";
import { estado2fa } from "@/lib/seguridad/dosFactores";
import { RegenerarForm } from "./RegenerarForm";

export const dynamic = "force-dynamic";

/** Estado del segundo factor del superadmin y regeneración de códigos. Solo en español. */
export default async function SeguridadAdminPage() {
  const user = await getSessionUser();
  if (user?.rol !== "superadmin") return null;
  const estado = await estado2fa(user.id);

  return (
    <div className="min-h-screen bg-(--bone)">
      <div className="max-w-xl mx-auto px-4 py-12">
        <h1 className="font-display text-3xl font-semibold text-(--green) mb-6">
          Verificación en dos pasos
        </h1>
        <div className="bg-(--bone-2) rounded-lg p-8 shadow-sm border border-(--line) space-y-4">
          <p className="text-(--ink)">
            Estado: <strong>{estado.activo ? "activa" : "no activa"}</strong>
          </p>
          <p className="text-(--ink)">
            Códigos de recuperación sin usar: <strong>{estado.recuperacionRestantes}</strong>
          </p>
          {estado.recuperacionRestantes <= 3 && (
            <p className="text-sm" style={{ color: "#7a3d12" }}>
              Te quedan pocos códigos: genera unos nuevos.
            </p>
          )}
          <RegenerarForm />
        </div>
      </div>
    </div>
  );
}
