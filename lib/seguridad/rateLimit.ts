import "server-only";

import { headers } from "next/headers";
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { rateLimits } from "@/lib/db/schema";

/**
 * Límite de envíos de ventana fija, persistido en Postgres (tabla rate_limits).
 *
 * Un único INSERT … ON CONFLICT DO UPDATE es atómico: dos peticiones
 * simultáneas nunca leen el mismo contador (válido con Neon HTTP, sin
 * transacciones). Si la ventana caducó, el contador vuelve a 1.
 *
 * Fail-open: si la BD falla, se deja pasar (no se rompe el formulario por el
 * limitador), pero se registra el error.
 */
export async function permitir(
  clave: string,
  max: number,
  ventanaSeg: number
): Promise<boolean> {
  try {
    const [row] = await db
      .insert(rateLimits)
      .values({ key: clave, count: 1, windowStart: new Date() })
      .onConflictDoUpdate({
        target: rateLimits.key,
        set: {
          count: sql`CASE WHEN ${rateLimits.windowStart} < now() - make_interval(secs => ${ventanaSeg}) THEN 1 ELSE ${rateLimits.count} + 1 END`,
          windowStart: sql`CASE WHEN ${rateLimits.windowStart} < now() - make_interval(secs => ${ventanaSeg}) THEN now() ELSE ${rateLimits.windowStart} END`,
        },
      })
      .returning({ count: rateLimits.count });
    return (row?.count ?? 0) <= max;
  } catch (e) {
    console.error("rateLimit:", e);
    return true;
  }
}

/** IP del cliente (Vercel rellena x-forwarded-for / x-real-ip). */
export async function ipCliente(): Promise<string> {
  const h = await headers();
  const xff = h.get("x-forwarded-for");
  if (xff) return xff.split(",")[0].trim();
  return h.get("x-real-ip")?.trim() || "desconocida";
}

/** Atajo: límite por IP para una acción concreta. */
export async function permitirPorIp(
  accion: string,
  max: number,
  ventanaSeg: number
): Promise<boolean> {
  return permitir(`${accion}:ip:${await ipCliente()}`, max, ventanaSeg);
}
