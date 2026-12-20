import { getSessionUser } from "@/lib/auth/session";
import { listarUnidades } from "@/lib/formacion/contenido";
import { leerInscripcion, perfilBasico, puedeRevisar } from "@/lib/formacion/datos";
import { generarCertificado } from "@/lib/formacion/certificado";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Certificado del propio alumno, o de `?alumno=` para su formador / superadmin. */
export async function GET(req: Request) {
  const user = await getSessionUser();
  if (!user) return new Response("No autorizado", { status: 401 });
  const pedido = new URL(req.url).searchParams.get("alumno");
  const alumnoId = pedido && pedido !== user.id ? pedido : user.id;
  if (alumnoId !== user.id && !(await puedeRevisar(user, alumnoId))) {
    return new Response("No autorizado", { status: 403 });
  }
  const [insc, perfil] = await Promise.all([leerInscripcion(alumnoId), perfilBasico(alumnoId)]);
  if (!insc?.certificadoAt || !perfil) return new Response("Certificado no disponible", { status: 404 });

  const horasOnline = listarUnidades().reduce((s, u) => s + u.horas, 0);
  const bytes = await generarCertificado({
    nombre: perfil.nombre ?? perfil.email ?? "Acompañante",
    fecha: insc.certificadoAt,
    horas: horasOnline + 3,
    id: alumnoId,
  });
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": 'inline; filename="certificado-costacompanion.pdf"',
      "Cache-Control": "private, no-store",
    },
  });
}
