import "server-only";

import type { PushPayload } from "@/lib/push/strings";
import {
  construirJwt,
  construirMensaje,
  leerCuentaServicio,
  type CuentaServicio,
} from "@/lib/push/fcmCore";

export { CANAL_ANDROID } from "@/lib/push/fcmCore";

/**
 * Envío de notificaciones nativas (Android e iOS) por Firebase Cloud Messaging,
 * API HTTP v1. Sin dependencias: el token OAuth2 se obtiene firmando un JWT
 * (RS256) con la cuenta de servicio y canjeándolo en Google.
 *
 * Variable de entorno (solo servidor, NUNCA pública):
 *   FIREBASE_SERVICE_ACCOUNT — el JSON de la cuenta de servicio de Firebase,
 *   tal cual o codificado en base64 (más cómodo de pegar en Vercel).
 *
 * En iOS, FCM entrega a través de APNs: requiere subir la clave APNs (.p8) en
 * la consola de Firebase; el servidor no cambia.
 */

let cuentaCache: CuentaServicio | null | undefined;

function cuenta(): CuentaServicio | null {
  if (cuentaCache === undefined) {
    cuentaCache = leerCuentaServicio(process.env.FIREBASE_SERVICE_ACCOUNT);
  }
  return cuentaCache;
}

/** ¿Está configurado el envío FCM? (sin cuenta de servicio ⇒ no-op). */
export function fcmConfigurado(): boolean {
  return cuenta() !== null;
}

let tokenCache: { valor: string; caduca: number } | null = null;

async function accessToken(c: CuentaServicio): Promise<string> {
  const ahora = Date.now();
  if (tokenCache && tokenCache.caduca - 60_000 > ahora) return tokenCache.valor;

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: construirJwt(c, Math.floor(ahora / 1000)),
    }),
  });
  if (!res.ok) {
    throw new Error(`FCM OAuth ${res.status}: ${(await res.text()).slice(0, 300)}`);
  }
  const json = (await res.json()) as { access_token: string; expires_in: number };
  tokenCache = { valor: json.access_token, caduca: ahora + json.expires_in * 1000 };
  return json.access_token;
}

export type ResultadoFcm = "ok" | "token_invalido" | "error";

/**
 * Envía a un token de dispositivo. "token_invalido" ⇒ el dispositivo ya no
 * existe (app desinstalada, token rotado): quien llama revoca la fila.
 */
export async function enviarFcm(
  token: string,
  payload: PushPayload
): Promise<ResultadoFcm> {
  const c = cuenta();
  if (!c) return "error";
  try {
    const res = await fetch(
      `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(c.project_id)}/messages:send`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${await accessToken(c)}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(construirMensaje(token, payload)),
      }
    );
    if (res.ok) return "ok";

    const texto = await res.text();
    // 404 UNREGISTERED / 400 INVALID_ARGUMENT sobre el token ⇒ token muerto.
    if (res.status === 404 || /UNREGISTERED|registration token/i.test(texto)) {
      return "token_invalido";
    }
    if (res.status === 401) tokenCache = null; // fuerza renovar el OAuth
    console.error(`FCM fallo (${res.status}):`, texto.slice(0, 300));
    return "error";
  } catch (e) {
    console.error("FCM fallo de red:", e);
    return "error";
  }
}
