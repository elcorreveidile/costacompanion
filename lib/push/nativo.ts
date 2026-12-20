"use client";

import { Capacitor } from "@capacitor/core";
import { registrarTokenFcm } from "@/lib/push/actions";

/**
 * Push en la app nativa (Capacitor, Android e iOS) — solo cliente.
 *
 * - El permiso se pide SOLO desde el botón «Activar notificaciones»
 *   (`pedirPermiso: true`). Nunca automáticamente.
 * - Si el permiso ya estaba concedido, el puente (CapacitorPushBridge) vuelve
 *   a registrar en silencio al cargar o al cambiar de usuario: así el token
 *   rotado o el usuario nuevo quedan siempre al día en el servidor.
 * - Import dinámico del plugin: el bundle web no carga Capacitor nativo.
 */

/** Mismo id que CANAL_ANDROID en lib/push/fcm.ts. */
const CANAL_ANDROID = "avisos";

export function esNativo(): boolean {
  return Capacitor.isNativePlatform();
}

export type EstadoPermiso = "concedido" | "denegado" | "pendiente" | "no_nativo";

export async function estadoPermisoNativo(): Promise<EstadoPermiso> {
  if (!esNativo()) return "no_nativo";
  const { PushNotifications } = await import("@capacitor/push-notifications");
  const { receive } = await PushNotifications.checkPermissions();
  return receive === "granted" ? "concedido" : receive === "denied" ? "denegado" : "pendiente";
}

let registroEnCurso: Promise<boolean> | null = null;

/**
 * Registra el dispositivo en FCM y guarda el token en el servidor.
 * Resuelve true si el token quedó guardado para el usuario actual.
 */
export function registrarPushNativo(opts: { pedirPermiso: boolean }): Promise<boolean> {
  if (!esNativo()) return Promise.resolve(false);
  // Evita registros solapados (botón + puente a la vez).
  if (registroEnCurso) return registroEnCurso;

  registroEnCurso = (async () => {
    const { PushNotifications } = await import("@capacitor/push-notifications");

    let { receive } = await PushNotifications.checkPermissions();
    if (receive !== "granted") {
      if (!opts.pedirPermiso || receive === "denied") return false;
      ({ receive } = await PushNotifications.requestPermissions());
      if (receive !== "granted") return false;
    }

    if (Capacitor.getPlatform() === "android") {
      // Canal de prioridad alta (avisos emergentes). Idempotente.
      await PushNotifications.createChannel({
        id: CANAL_ANDROID,
        name: "Avisos",
        description: "Reservas, mensajes y recordatorios",
        importance: 4,
        visibility: 0, // privada: en pantalla bloqueada no se muestra el contenido
      }).catch(() => undefined);
    }

    const token = await new Promise<string | null>((resolve) => {
      const handles: { remove: () => Promise<void> }[] = [];
      let terminado = false;
      const guardar = (h: { remove: () => Promise<void> }) => {
        // Si ya terminó antes de que el listener quedara registrado, quitarlo ya.
        if (terminado) h.remove().catch(() => undefined);
        else handles.push(h);
      };
      const fin = (v: string | null) => {
        if (terminado) return;
        terminado = true;
        clearTimeout(t);
        handles.forEach((h) => h.remove().catch(() => undefined));
        resolve(v);
      };
      const t = setTimeout(() => fin(null), 15_000);
      PushNotifications.addListener("registration", (tk) => fin(tk?.value || null)).then(guardar);
      PushNotifications.addListener("registrationError", (err) => {
        console.error("push nativo: registrationError:", err);
        fin(null);
      }).then(guardar);
      PushNotifications.register().catch((e) => {
        console.error("push nativo: register:", e);
        fin(null);
      });
    });
    if (!token) return false;

    const r = await registrarTokenFcm(token);
    return r.ok;
  })().finally(() => {
    registroEnCurso = null;
  });

  return registroEnCurso;
}

/** Solo rutas internas: la URL viene del payload del servidor, pero por si acaso. */
export function rutaInternaSegura(url: unknown): string | null {
  if (typeof url !== "string" || !url.startsWith("/") || url.startsWith("//")) return null;
  return url;
}
