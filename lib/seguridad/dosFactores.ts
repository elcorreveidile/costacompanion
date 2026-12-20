import "server-only";

import { randomInt } from "node:crypto";
import { and, eq, isNull, lt, or, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { profiles } from "@/lib/db/schema";
import { permitir } from "@/lib/seguridad/rateLimit";
import { emailCodigoAlta2fa } from "@/lib/email";
import {
  cifrar,
  derivarClave,
  descifrar,
  generarCodigosRecuperacion,
  generarSecreto,
  hashCodigoEmail,
  hashRecuperacion,
  igualesHex,
  verificarTotp,
} from "@/lib/seguridad/totp";

/**
 * Segundo factor del superadmin: TOTP (app de autenticación) + códigos de
 * recuperación de un solo uso.
 *
 * El alta exige además un código enviado al email del superadmin: quien solo
 * conozca el PIN no puede registrar su propia app.
 */

const ALTA_VIGENCIA_MS = 15 * 60_000;
const N_RECUPERACION = 10;

function clave(): Buffer {
  const s = process.env.AUTH_SECRET;
  if (!s) throw new Error("AUTH_SECRET es obligatoria para el segundo factor.");
  return derivarClave(s);
}

interface AltaPendiente {
  s: string; // secreto base32
  c: string; // hash del código enviado por email
  e: number; // caducidad (ms)
}

export interface Estado2fa {
  activo: boolean;
  recuperacionRestantes: number;
  /** Secreto del alta en curso (para pintar el QR), si no ha caducado. */
  altaSecreto: string | null;
}

export async function estado2fa(uid: string): Promise<Estado2fa> {
  const [p] = await db
    .select({
      secreto: profiles.totpSecreto,
      rec: profiles.totpRecuperacion,
      pend: profiles.totpPendiente,
    })
    .from(profiles)
    .where(eq(profiles.id, uid))
    .limit(1);
  let altaSecreto: string | null = null;
  if (!p?.secreto && p?.pend) {
    try {
      const a = JSON.parse(descifrar(p.pend, clave())) as AltaPendiente;
      if (a.e > Date.now()) altaSecreto = a.s;
    } catch {
      altaSecreto = null;
    }
  }
  return {
    activo: !!p?.secreto,
    recuperacionRestantes: p?.rec?.length ?? 0,
    altaSecreto,
  };
}

/**
 * Verifica un código TOTP (6 dígitos) o de recuperación y lo CONSUME:
 * un TOTP no se acepta dos veces (ni uno anterior), y un código de
 * recuperación desaparece al usarse. 5 intentos cada 15 min.
 */
export async function verificarSegundoFactor(
  uid: string,
  codigoRaw: string
): Promise<boolean> {
  const codigo = codigoRaw.trim().replace(/\s+/g, "");
  if (!codigo || codigo.length > 32) return false;
  if (!(await permitir(`2fa:${uid}`, 5, 15 * 60))) return false;

  const [p] = await db
    .select({ secreto: profiles.totpSecreto })
    .from(profiles)
    .where(eq(profiles.id, uid))
    .limit(1);
  if (!p?.secreto) return false;

  if (/^\d{6}$/.test(codigo)) {
    let secreto: string;
    try {
      secreto = descifrar(p.secreto, clave());
    } catch (e) {
      console.error("2fa: no se pudo descifrar el secreto", e);
      return false;
    }
    const paso = verificarTotp(secreto, codigo, Date.now());
    if (paso === null) return false;
    // Anti-reutilización atómica: solo pasa si el paso es posterior al último usado.
    const [ok] = await db
      .update(profiles)
      .set({ totpUltimoPaso: paso })
      .where(
        and(
          eq(profiles.id, uid),
          or(isNull(profiles.totpUltimoPaso), lt(profiles.totpUltimoPaso, paso))
        )
      )
      .returning({ id: profiles.id });
    return !!ok;
  }

  // Código de recuperación: se elimina del array en la misma sentencia.
  const h = hashRecuperacion(codigo);
  const [ok] = await db
    .update(profiles)
    .set({ totpRecuperacion: sql`array_remove(${profiles.totpRecuperacion}, ${h})` })
    .where(and(eq(profiles.id, uid), sql`${h} = ANY(${profiles.totpRecuperacion})`))
    .returning({ id: profiles.id });
  return !!ok;
}

/** Empieza el alta: genera el secreto y envía el código de confirmación al email. */
export async function iniciarAlta2fa(
  uid: string
): Promise<{ ok: true } | { error: string }> {
  if (!(await permitir(`2fa-alta-envio:${uid}`, 3, 60 * 60))) {
    return { error: "Demasiados envíos. Espera una hora e inténtalo de nuevo." };
  }
  const [p] = await db
    .select({ email: profiles.email, secreto: profiles.totpSecreto })
    .from(profiles)
    .where(eq(profiles.id, uid))
    .limit(1);
  if (!p) return { error: "Perfil no encontrado." };
  if (p.secreto) return { error: "La verificación en dos pasos ya está activa." };
  if (!p.email) {
    return { error: "Tu perfil no tiene email: hace falta para confirmar el alta." };
  }

  const codigo = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const alta: AltaPendiente = {
    s: generarSecreto(),
    c: hashCodigoEmail(uid, codigo),
    e: Date.now() + ALTA_VIGENCIA_MS,
  };
  await db
    .update(profiles)
    .set({ totpPendiente: cifrar(JSON.stringify(alta), clave()) })
    .where(and(eq(profiles.id, uid), isNull(profiles.totpSecreto)));

  try {
    await emailCodigoAlta2fa({ to: p.email, codigo });
  } catch (e) {
    console.error("2fa: envío del código de alta", e);
    return { error: "No se pudo enviar el email. Inténtalo de nuevo." };
  }
  return { ok: true };
}

/**
 * Confirma el alta con el código del email + un TOTP de la app. Activa el
 * secreto y devuelve los códigos de recuperación (en claro, UNA sola vez).
 * El TOTP no se consume aquí: lo consume después la verificación de sesión.
 */
export async function confirmarAlta2fa(
  uid: string,
  codigoEmail: string,
  codigoTotp: string
): Promise<{ codigos: string[] } | { error: string }> {
  if (!(await permitir(`2fa-alta:${uid}`, 5, 15 * 60))) {
    return { error: "Demasiados intentos. Espera 15 minutos." };
  }
  const [p] = await db
    .select({ secreto: profiles.totpSecreto, pend: profiles.totpPendiente })
    .from(profiles)
    .where(eq(profiles.id, uid))
    .limit(1);
  if (!p) return { error: "Perfil no encontrado." };
  if (p.secreto) return { error: "La verificación en dos pasos ya está activa." };
  if (!p.pend) return { error: "Primero pide el código por email." };

  let alta: AltaPendiente;
  try {
    alta = JSON.parse(descifrar(p.pend, clave())) as AltaPendiente;
  } catch {
    return { error: "El alta no es válida. Pide un código nuevo." };
  }
  if (alta.e <= Date.now()) return { error: "El código del email ha caducado. Pide otro." };
  if (!igualesHex(alta.c, hashCodigoEmail(uid, codigoEmail.trim()))) {
    return { error: "El código del email no es correcto." };
  }
  if (verificarTotp(alta.s, codigoTotp.trim(), Date.now()) === null) {
    return { error: "El código de la app no es correcto. Revisa la hora del móvil." };
  }

  const codigos = generarCodigosRecuperacion(N_RECUPERACION);
  const [ok] = await db
    .update(profiles)
    .set({
      totpSecreto: cifrar(alta.s, clave()),
      totpUltimoPaso: null,
      totpRecuperacion: codigos.map(hashRecuperacion),
      totpPendiente: null,
    })
    .where(
      and(
        eq(profiles.id, uid),
        isNull(profiles.totpSecreto),
        eq(profiles.totpPendiente, p.pend)
      )
    )
    .returning({ id: profiles.id });
  if (!ok) return { error: "El alta cambió mientras tanto. Vuelve a empezar." };
  return { codigos };
}

/** Sustituye los códigos de recuperación (exige un TOTP válido). */
export async function regenerarRecuperacion(
  uid: string,
  codigoTotp: string
): Promise<{ codigos: string[] } | { error: string }> {
  if (!/^\d{6}$/.test(codigoTotp.trim())) {
    return { error: "Introduce el código de 6 dígitos de tu app." };
  }
  if (!(await verificarSegundoFactor(uid, codigoTotp))) {
    return { error: "Código incorrecto o demasiados intentos." };
  }
  const codigos = generarCodigosRecuperacion(N_RECUPERACION);
  await db
    .update(profiles)
    .set({ totpRecuperacion: codigos.map(hashRecuperacion) })
    .where(eq(profiles.id, uid));
  return { codigos };
}
