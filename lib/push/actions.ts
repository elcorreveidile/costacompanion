"use server";

import { cookies, headers } from "next/headers";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { pushSubscriptions } from "@/lib/db/schema";
import { getSessionUser } from "@/lib/auth/session";

/**
 * El servidor hace POST al endpoint de cada suscripción: solo se aceptan
 * URLs https de los servicios push de los navegadores (evita que se use para
 * hacer peticiones desde el servidor a direcciones arbitrarias).
 */
const PUSH_HOSTS = [
  /(^|\.)push\.services\.mozilla\.com$/,
  /^fcm\.googleapis\.com$/,
  /^android\.googleapis\.com$/,
  /(^|\.)notify\.windows\.com$/,
  /(^|\.)push\.apple\.com$/,
];

function endpointValido(endpoint: string): boolean {
  if (endpoint.length > 2000) return false;
  try {
    const u = new URL(endpoint);
    return u.protocol === "https:" && PUSH_HOSTS.some((re) => re.test(u.hostname));
  } catch {
    return false;
  }
}

/**
 * Alta/renovación de una suscripción web push (upsert por endpoint, que es
 * único). Llamada desde el botón «Activar notificaciones» de los dashboards;
 * NUNCA se pide permiso automáticamente.
 */
export async function suscribirseAPush(subscripcion: {
  endpoint?: string;
  keys?: { p256dh?: string; auth?: string };
}): Promise<{ ok: boolean }> {
  const user = await getSessionUser();
  if (!user) return { ok: false };

  const endpoint = subscripcion?.endpoint;
  const p256dh = subscripcion?.keys?.p256dh;
  const auth = subscripcion?.keys?.auth;
  if (!endpoint || !p256dh || !auth) return { ok: false };
  if (!endpointValido(endpoint) || p256dh.length > 200 || auth.length > 100) {
    return { ok: false };
  }

  const h = await headers();
  const userAgent = h.get("user-agent")?.slice(0, 300) ?? null;

  await db
    .insert(pushSubscriptions)
    .values({
      profileId: user.id,
      plataforma: "web",
      endpoint,
      p256dh,
      auth,
      userAgent,
    })
    .onConflictDoUpdate({
      target: pushSubscriptions.endpoint,
      set: {
        profileId: user.id,
        p256dh,
        auth,
        userAgent,
        revocadaAt: null, // reactivar si estaba revocada
      },
    });

  return { ok: true };
}

/** Baja de una suscripción (el propio navegador la anula al desuscribirse). */
export async function anularSuscripcionPush(endpoint: string): Promise<{ ok: boolean }> {
  const user = await getSessionUser();
  if (!user || !endpoint) return { ok: false };
  await db
    .update(pushSubscriptions)
    .set({ revocadaAt: new Date() })
    // Solo las suscripciones propias.
    .where(
      and(
        eq(pushSubscriptions.endpoint, endpoint),
        eq(pushSubscriptions.profileId, user.id)
      )
    );
  return { ok: true };
}

/** Cookie (httpOnly) con el token FCM de ESTE dispositivo, para darlo de baja al cerrar sesión. */
const COOKIE_FCM = "cc_fcm";
const TOKEN_FCM_RE = /^[A-Za-z0-9_:.-]{20,4096}$/;

/**
 * Registro del token FCM desde la app nativa (Capacitor, Android e iOS).
 * Upsert por `endpoint` sintético único (`fcm:<token>`): si el mismo
 * dispositivo inicia sesión con otra cuenta, la fila pasa a la nueva cuenta.
 */
export async function registrarTokenFcm(token: string): Promise<{ ok: boolean }> {
  const user = await getSessionUser();
  if (!user || typeof token !== "string" || !TOKEN_FCM_RE.test(token)) {
    return { ok: false };
  }

  const h = await headers();
  const endpoint = `fcm:${token}`;
  await db
    .insert(pushSubscriptions)
    .values({
      profileId: user.id,
      plataforma: "fcm",
      endpoint,
      tokenFcm: token,
      userAgent: h.get("user-agent")?.slice(0, 300) ?? null,
    })
    .onConflictDoUpdate({
      target: pushSubscriptions.endpoint,
      set: {
        profileId: user.id,
        tokenFcm: token,
        revocadaAt: null,
      },
    });

  (await cookies()).set(COOKIE_FCM, token, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });

  return { ok: true };
}

/**
 * Baja del dispositivo actual al cerrar sesión: así un móvil compartido no
 * sigue recibiendo avisos de la cuenta anterior. Best-effort, nunca lanza.
 * La llama signOut. Expuesta como server action es inofensiva: solo afecta
 * al dispositivo de la cookie de quien la llama.
 */
export async function revocarDispositivoActual(): Promise<void> {
  try {
    const jar = await cookies();
    const token = jar.get(COOKIE_FCM)?.value;
    if (!token) return;
    await db
      .update(pushSubscriptions)
      .set({ revocadaAt: new Date() })
      .where(eq(pushSubscriptions.endpoint, `fcm:${token}`));
    jar.delete(COOKIE_FCM);
  } catch (e) {
    console.error("revocarDispositivoActual:", e);
  }
}
