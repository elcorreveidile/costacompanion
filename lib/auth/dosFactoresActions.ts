"use server";

import { redirect } from "next/navigation";
import { unstable_update } from "@/auth";
import { ROL_SUPERADMIN_PENDIENTE_2FA } from "@/auth.config";
import { getSessionUser } from "@/lib/auth/session";
import {
  confirmarAlta2fa as confirmarAlta,
  iniciarAlta2fa as iniciarAlta,
  regenerarRecuperacion,
} from "@/lib/seguridad/dosFactores";

export type Estado2faForm = { error?: string; enviado?: boolean; codigos?: string[] };

/** Solo un superadmin real (con el 2FA pendiente) puede usar el flujo de /auth/2fa. */
async function superadminPendiente() {
  const user = await getSessionUser();
  return user?.rol === ROL_SUPERADMIN_PENDIENTE_2FA ? user : null;
}

/** Ruta interna segura para volver tras verificar (solo /admin…). */
function destino(raw: FormDataEntryValue | null): string {
  const r = typeof raw === "string" ? raw : "";
  return /^\/admin(\/[A-Za-z0-9/_-]*)?$/.test(r) ? r : "/admin";
}

/**
 * Pide al motor de Auth.js que verifique el código y, si vale, marque la
 * sesión (el código se comprueba dentro del callback jwt, contra la BD).
 */
async function marcarSesion(codigo: string): Promise<boolean> {
  const s = await unstable_update({ codigo2fa: codigo } as never);
  return s?.user?.rol === "superadmin";
}

export async function verificar2fa(
  _prev: Estado2faForm,
  formData: FormData
): Promise<Estado2faForm> {
  if (!(await superadminPendiente())) redirect("/post-login");
  const codigo = String(formData.get("codigo") ?? "").trim();
  if (!codigo) return { error: "Introduce el código." };
  if (!(await marcarSesion(codigo))) {
    return { error: "Código incorrecto, ya usado o demasiados intentos (espera 15 minutos)." };
  }
  redirect(destino(formData.get("redirect")));
}

export async function enviarCodigoAlta2fa(
  _prev: Estado2faForm,
  _formData: FormData
): Promise<Estado2faForm> {
  const user = await superadminPendiente();
  if (!user) redirect("/post-login");
  const r = await iniciarAlta(user.id);
  if ("error" in r) return { error: r.error };
  redirect("/auth/2fa?alta=1");
}

export async function confirmarAlta2fa(
  _prev: Estado2faForm,
  formData: FormData
): Promise<Estado2faForm> {
  const user = await superadminPendiente();
  if (!user) redirect("/post-login");
  const codigoEmail = String(formData.get("codigoEmail") ?? "");
  const codigoTotp = String(formData.get("codigoTotp") ?? "");
  const r = await confirmarAlta(user.id, codigoEmail, codigoTotp);
  if ("error" in r) return { error: r.error };
  // El mismo TOTP (aún sin consumir) desbloquea la sesión.
  await marcarSesion(codigoTotp.trim());
  return { codigos: r.codigos };
}

export async function regenerarCodigos2fa(
  _prev: Estado2faForm,
  formData: FormData
): Promise<Estado2faForm> {
  const user = await getSessionUser();
  if (user?.rol !== "superadmin") return { error: "No autorizado." };
  const r = await regenerarRecuperacion(user.id, String(formData.get("codigo") ?? ""));
  if ("error" in r) return { error: r.error };
  return { codigos: r.codigos };
}
