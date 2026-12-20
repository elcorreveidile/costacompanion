"use server";

import { signIn, signOut as authSignOut } from "@/auth";
import { AuthError } from "next-auth";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { profiles } from "@/lib/db/schema";
import { getSessionUser } from "@/lib/auth/session";
import { permitir, permitirPorIp } from "@/lib/seguridad/rateLimit";
import { revocarDispositivoActual } from "@/lib/push/actions";

type IdiomaPreferido = "es" | "en" | "fr" | "de" | "nl" | "ru" | "uk";
const IDIOMAS_VALIDOS: IdiomaPreferido[] = ["es", "en", "fr", "de", "nl", "ru", "uk"];

/**
 * Envía un enlace mágico (Auth.js + SMTP de Brevo).
 * Redirige a /auth/login?sent=1 en caso de éxito.
 */
export async function signInWithMagicLink(formData: FormData): Promise<void> {
  const email = (formData.get("email") as string | null)?.trim();
  const next = (formData.get("redirect") as string | null) ?? "";

  if (!email || !email.includes("@")) {
    redirect("/auth/login?error=invalid_email");
  }

  // Aviso amable antes de llegar a Auth.js (que aplica además su propio límite).
  const permitido =
    (await permitir(`magic-form:email:${email.toLowerCase()}`, 3, 15 * 60)) &&
    (await permitirPorIp("magic-form", 10, 15 * 60));
  if (!permitido) redirect("/auth/login?error=demasiados");

  try {
    await signIn("nodemailer", {
      email,
      redirect: false,
      // Tras validar el enlace, aterriza en el selector de rol, no en /auth/login.
      redirectTo: next || "/post-login",
    });
  } catch (error) {
    console.error("Error enviando Magic Link:", error);
    redirect("/auth/login?error=send_failed");
  }

  const sentUrl = next
    ? `/auth/login?sent=1&redirect=${encodeURIComponent(next)}`
    : "/auth/login?sent=1";
  redirect(sentUrl);
}

/**
 * Acceso con número de usuario + PIN (Auth.js, provider Credentials).
 * En éxito, signIn lanza la redirección a /post-login; si falla, capturamos
 * el AuthError y volvemos al login con error.
 */
export async function signInWithPin(formData: FormData): Promise<void> {
  const numeroUsuario = (formData.get("numeroUsuario") as string | null)?.trim();
  const pin = (formData.get("pin") as string | null) ?? "";

  if (!numeroUsuario || !pin) {
    redirect("/auth/login?error=pin");
  }

  try {
    await signIn("pin", { numeroUsuario, pin, redirectTo: "/post-login" });
  } catch (error) {
    if (error instanceof AuthError) {
      redirect("/auth/login?error=pin");
    }
    throw error; // re-lanza NEXT_REDIRECT (éxito) y otros
  }
}

/**
 * Acceso con Google (Auth.js, provider OAuth).
 * En éxito, signIn lanza la redirección hacia Google (NEXT_REDIRECT);
 * si Google devuelve un error, volvemos al login con mensaje genérico.
 */
export async function signInWithGoogle(formData: FormData): Promise<void> {
  const next = (formData.get("redirect") as string | null) ?? "";
  try {
    await signIn("google", { redirectTo: next || "/post-login" });
  } catch (error) {
    if (error instanceof AuthError) {
      redirect("/auth/login?error=google");
    }
    throw error; // re-lanza NEXT_REDIRECT (hacia Google) y otros
  }
}

/** Cierra la sesión y redirige al inicio. */
export async function signOut(): Promise<void> {
  // App nativa: el dispositivo deja de recibir avisos de esta cuenta.
  await revocarDispositivoActual();
  await authSignOut({ redirectTo: "/" });
}

/** Actualiza el perfil del usuario autenticado. */
export async function updateProfile(formData: FormData): Promise<void> {
  const user = await getSessionUser();
  if (!user) redirect("/auth/login");

  const nombre = formData.get("nombre") as string;
  const telefono = formData.get("telefono") as string;
  const rawIdioma = formData.get("idioma_preferido") as string;
  const idioma_preferido: IdiomaPreferido = IDIOMAS_VALIDOS.includes(
    rawIdioma as IdiomaPreferido
  )
    ? (rawIdioma as IdiomaPreferido)
    : "es";

  await db
    .update(profiles)
    .set({
      nombre: nombre || null,
      telefono: telefono || null,
      idiomaPreferido: idioma_preferido,
    })
    .where(eq(profiles.id, user.id));

  revalidatePath("/profile");
  redirect("/profile");
}
