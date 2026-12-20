import { createSign } from "node:crypto";
import type { PushPayload } from "@/lib/push/strings";

/**
 * Partes PURAS del envío FCM (sin red ni estado): lectura de la cuenta de
 * servicio, firma del JWT y forma del mensaje. Separadas de lib/push/fcm.ts
 * para poder probarlas con node:test (tests/fcm.test.ts).
 */

export interface CuentaServicio {
  project_id: string;
  client_email: string;
  private_key: string;
}

/** Canal Android con prioridad alta (lo crea la app; ver lib/push/nativo.ts). */
export const CANAL_ANDROID = "avisos";

export function leerCuentaServicio(raw: string | undefined): CuentaServicio | null {
  if (!raw) return null;
  try {
    const texto = raw.trim().startsWith("{")
      ? raw
      : Buffer.from(raw, "base64").toString("utf8");
    const json = JSON.parse(texto) as Partial<CuentaServicio>;
    if (!json.project_id || !json.client_email || !json.private_key) return null;
    return {
      project_id: json.project_id,
      client_email: json.client_email,
      // Si se pegó con "\n" literales, restaurar los saltos de línea.
      private_key: json.private_key.replace(/\\n/g, "\n"),
    };
  } catch {
    return null;
  }
}

function b64url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=+$/, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

/** JWT firmado para el flujo OAuth2 de cuentas de servicio de Google. */
export function construirJwt(c: CuentaServicio, ahoraSeg: number): string {
  const cabecera = { alg: "RS256", typ: "JWT" };
  const claims = {
    iss: c.client_email,
    scope: "https://www.googleapis.com/auth/firebase.messaging",
    aud: "https://oauth2.googleapis.com/token",
    iat: ahoraSeg,
    exp: ahoraSeg + 3600,
  };
  const sinFirma = `${b64url(JSON.stringify(cabecera))}.${b64url(JSON.stringify(claims))}`;
  const firma = createSign("RSA-SHA256").update(sinFirma).sign(c.private_key);
  return `${sinFirma}.${b64url(firma)}`;
}

/** Mensaje FCM v1 a partir del payload común (el mismo que usa web push). */
export function construirMensaje(token: string, payload: PushPayload) {
  return {
    message: {
      token,
      notification: { title: payload.title, body: payload.body },
      // La app lee data.url al pulsar la notificación (pushNotificationActionPerformed).
      data: { url: payload.url, ...(payload.tag ? { tag: payload.tag } : {}) },
      android: {
        priority: "HIGH",
        notification: {
          channel_id: CANAL_ANDROID,
          color: "#2C4A3B",
          ...(payload.tag ? { tag: payload.tag } : {}),
        },
      },
      apns: {
        headers: payload.tag ? { "apns-collapse-id": payload.tag.slice(0, 64) } : {},
        payload: { aps: { sound: "default" } },
      },
    },
  };
}
