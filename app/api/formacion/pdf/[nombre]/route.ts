import { readFile } from "node:fs/promises";
import { getSessionUser } from "@/lib/auth/session";
import { rutaPdf } from "@/lib/formacion/contenido";

export const runtime = "nodejs";

/** PDF de un documento o de los ejercicios de una unidad (acompañantes y superadmin). */
export async function GET(_req: Request, { params }: { params: Promise<{ nombre: string }> }) {
  const user = await getSessionUser();
  if (!user || (user.rol !== "acompanante" && user.rol !== "superadmin")) {
    return new Response("No autorizado", { status: 401 });
  }
  const { nombre } = await params;
  const ruta = rutaPdf(nombre.replace(/\.pdf$/, ""));
  if (!ruta) return new Response("No encontrado", { status: 404 });
  const datos = await readFile(ruta);
  return new Response(new Uint8Array(datos), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="costacompanion-${nombre.replace(/\.pdf$/, "")}.pdf"`,
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
