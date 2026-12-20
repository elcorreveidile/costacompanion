"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { esNativo, registrarPushNativo, rutaInternaSegura } from "@/lib/push/nativo";

/**
 * Puente de notificaciones para la app nativa (Capacitor). En navegador no
 * hace nada.
 *
 * 1. Al pulsar una notificación, navega a su `data.url` (ruta interna).
 * 2. Con sesión iniciada y permiso YA concedido, re-registra el dispositivo en
 *    silencio cada vez que cambia el usuario (login, cambio de cuenta): el token
 *    queda asociado a quien está usando la app. NUNCA pide permiso: eso solo lo
 *    hace el botón «Activar notificaciones».
 */
export function CapacitorPushBridge({ userId }: { userId: string | null }) {
  const router = useRouter();

  // 1. Pulsación de notificación ⇒ navegar. Un solo listener por montaje.
  useEffect(() => {
    if (!esNativo()) return;
    let handle: { remove: () => Promise<void> } | null = null;
    let cancelado = false;
    (async () => {
      const { PushNotifications } = await import("@capacitor/push-notifications");
      const h = await PushNotifications.addListener(
        "pushNotificationActionPerformed",
        (accion) => {
          const ruta = rutaInternaSegura(accion.notification?.data?.url);
          if (ruta) router.push(ruta);
        }
      );
      if (cancelado) h.remove().catch(() => undefined);
      else handle = h;
    })().catch((e) => console.error("CapacitorPushBridge (acción):", e));
    return () => {
      cancelado = true;
      handle?.remove().catch(() => undefined);
    };
  }, [router]);

  // 2. Re-registro silencioso por usuario.
  useEffect(() => {
    if (!userId || !esNativo()) return;
    registrarPushNativo({ pedirPermiso: false }).catch((e) =>
      console.error("CapacitorPushBridge (registro):", e)
    );
  }, [userId]);

  return null;
}
