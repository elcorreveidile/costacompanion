"use server";

import { db } from "@/lib/db";
import { anunciantes } from "@/lib/db/schema";
import { categoriaAnunciante, planAnunciante } from "@/lib/db/schema";
import type { CategoriaAnunciante, PlanAnunciante } from "@/types/supabase";
import { permitirPorIp } from "@/lib/seguridad/rateLimit";

/** Solo URLs http(s) absolutas (evita javascript:, data:… en el href público). */
function urlSegura(raw: string | null): string | null {
  if (!raw) return null;
  const conEsquema = /^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`;
  try {
    const u = new URL(conEsquema);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch {
    return null;
  }
}

function toSlug(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export async function registrarNegocio(
  formData: FormData
): Promise<{ error?: string }> {
  const nombreNegocio = (formData.get("nombre_negocio") as string | null)?.trim() ?? "";
  const categoria = (formData.get("categoria") as string | null) ?? "";
  const zona = (formData.get("zona") as string | null)?.trim() || null;
  const email = (formData.get("email") as string | null)?.trim() || null;
  const telefono = (formData.get("telefono") as string | null)?.trim() || null;
  const whatsapp = (formData.get("whatsapp") as string | null)?.trim() || null;
  const webRaw = (formData.get("web") as string | null)?.trim() || null;
  const web = urlSegura(webRaw);
  const plan = (formData.get("plan") as string | null) ?? "basico";
  const descEs = (formData.get("descripcion_es") as string | null)?.trim() || null;

  if (!nombreNegocio) return { error: "El nombre del negocio es obligatorio." };
  if (!email) return { error: "El email de contacto es obligatorio." };
  if (!categoria) return { error: "Selecciona una categoría." };
  if (!(categoriaAnunciante.enumValues as readonly string[]).includes(categoria)) {
    return { error: "Selecciona una categoría." };
  }
  if (!(planAnunciante.enumValues as readonly string[]).includes(plan)) {
    return { error: "Plan no válido." };
  }
  if (webRaw && !web) return { error: "La web no es una URL válida." };
  if (nombreNegocio.length > 150 || (descEs?.length ?? 0) > 5000) {
    return { error: "Algún campo es demasiado largo." };
  }
  // Formulario público: límite por IP.
  if (!(await permitirPorIp("registro-negocio", 5, 60 * 60))) {
    return { error: "Demasiadas solicitudes. Inténtalo más tarde." };
  }

  const slug = `${toSlug(nombreNegocio)}-${Date.now().toString(36)}`;

  try {
    await db.insert(anunciantes).values({
      nombreNegocio,
      slug,
      categoria: categoria as CategoriaAnunciante,
      zona,
      email,
      telefono,
      whatsapp,
      web,
      plan: plan as PlanAnunciante,
      descripcion: descEs ? { es: descEs } : null,
      activo: false,
    });
  } catch (e) {
    console.error("registrarNegocio:", e);
    return { error: "No se pudo registrar el negocio. Inténtalo de nuevo." };
  }
  return {};
}
