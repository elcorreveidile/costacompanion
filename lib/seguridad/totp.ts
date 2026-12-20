import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  hkdfSync,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";

/**
 * TOTP (RFC 6238) + códigos de recuperación + cifrado del secreto.
 * Módulo PURO (sin BD ni "server-only") para poder testearlo.
 *
 * Compatible con Google Authenticator, 1Password, Authy, etc.:
 * SHA-1, 6 dígitos, periodo de 30 s.
 */

export const PERIODO_S = 30;
const DIGITOS = 6;
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32Encode(buf: Buffer): string {
  let bits = 0;
  let valor = 0;
  let out = "";
  for (const byte of buf) {
    valor = (valor << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += B32[(valor >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32[(valor << (5 - bits)) & 31];
  return out;
}

export function base32Decode(s: string): Buffer {
  const limpio = s.toUpperCase().replace(/=+$/, "").replace(/\s+/g, "");
  let bits = 0;
  let valor = 0;
  const out: number[] = [];
  for (const c of limpio) {
    const idx = B32.indexOf(c);
    if (idx === -1) throw new Error("base32 inválido");
    valor = (valor << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((valor >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

/** Secreto nuevo de 160 bits, en base32 (lo que se mete en la app). */
export function generarSecreto(): string {
  return base32Encode(randomBytes(20));
}

/** HOTP (RFC 4226) para un contador dado. */
export function hotp(secreto: Buffer, contador: number): string {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(contador));
  const h = createHmac("sha1", secreto).update(msg).digest();
  const off = h[h.length - 1] & 0xf;
  const bin =
    ((h[off] & 0x7f) << 24) |
    (h[off + 1] << 16) |
    (h[off + 2] << 8) |
    h[off + 3];
  return String(bin % 10 ** DIGITOS).padStart(DIGITOS, "0");
}

export function pasoDe(ahoraMs: number): number {
  return Math.floor(ahoraMs / 1000 / PERIODO_S);
}

/**
 * Comprueba un código TOTP con tolerancia de ±`ventana` pasos (desfase de
 * reloj). Devuelve el paso que ha casado (para impedir su reutilización) o null.
 */
export function verificarTotp(
  secretoB32: string,
  codigo: string,
  ahoraMs: number,
  ventana = 1
): number | null {
  if (!/^\d{6}$/.test(codigo)) return null;
  const secreto = base32Decode(secretoB32);
  const actual = pasoDe(ahoraMs);
  for (let d = -ventana; d <= ventana; d++) {
    const paso = actual + d;
    const esperado = Buffer.from(hotp(secreto, paso));
    if (timingSafeEqual(esperado, Buffer.from(codigo))) return paso;
  }
  return null;
}

/** URL otpauth:// para el QR. */
export function otpauthUrl(cuenta: string, emisor: string, secretoB32: string): string {
  const label = encodeURIComponent(`${emisor}:${cuenta}`);
  const params = new URLSearchParams({
    secret: secretoB32,
    issuer: emisor,
    algorithm: "SHA1",
    digits: String(DIGITOS),
    period: String(PERIODO_S),
  });
  return `otpauth://totp/${label}?${params.toString()}`;
}

// ── Códigos de recuperación ───────────────────────────────────────────────────

const ALFABETO_REC = "abcdefghjkmnpqrstuvwxyz23456789"; // sin 0/o/1/l/i

/** Códigos de un solo uso, formato `xxxxx-xxxxx` (~49 bits cada uno). */
export function generarCodigosRecuperacion(n = 10): string[] {
  const out: string[] = [];
  for (let i = 0; i < n; i++) {
    const bytes = randomBytes(10);
    let s = "";
    for (let j = 0; j < 10; j++) {
      s += ALFABETO_REC[bytes[j] % ALFABETO_REC.length];
      if (j === 4) s += "-";
    }
    out.push(s);
  }
  return out;
}

export function normalizarRecuperacion(codigo: string): string {
  return codigo.toLowerCase().replace(/[^a-z0-9]/g, "");
}

/** Hash de un código de recuperación (alta entropía ⇒ SHA-256 basta). */
export function hashRecuperacion(codigo: string): string {
  return createHash("sha256").update(normalizarRecuperacion(codigo)).digest("hex");
}

/** Hash del código de confirmación enviado por email (ligado al usuario). */
export function hashCodigoEmail(uid: string, codigo: string): string {
  return createHash("sha256").update(`${uid}:${codigo}`).digest("hex");
}

export function igualesHex(a: string, b: string): boolean {
  const ba = Buffer.from(a, "hex");
  const bb = Buffer.from(b, "hex");
  return ba.length === bb.length && ba.length > 0 && timingSafeEqual(ba, bb);
}

// ── Cifrado en reposo del secreto (AES-256-GCM) ───────────────────────────────

/** Deriva la clave de cifrado de un secreto de la app (AUTH_SECRET). */
export function derivarClave(secretoApp: string): Buffer {
  return Buffer.from(
    hkdfSync("sha256", secretoApp, "costacompanion", "totp-v1", 32)
  );
}

export function cifrar(texto: string, clave: Buffer): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", clave, iv);
  const enc = Buffer.concat([c.update(texto, "utf8"), c.final()]);
  return ["v1", iv.toString("base64url"), c.getAuthTag().toString("base64url"), enc.toString("base64url")].join(".");
}

export function descifrar(blob: string, clave: Buffer): string {
  const [v, iv, tag, enc] = blob.split(".");
  if (v !== "v1" || !iv || !tag || !enc) throw new Error("formato de cifrado desconocido");
  const d = createDecipheriv("aes-256-gcm", clave, Buffer.from(iv, "base64url"));
  d.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([d.update(Buffer.from(enc, "base64url")), d.final()]).toString("utf8");
}
