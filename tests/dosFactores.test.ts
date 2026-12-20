import { test } from "node:test";
import assert from "node:assert/strict";
import {
  base32Decode,
  base32Encode,
  cifrar,
  derivarClave,
  descifrar,
  generarCodigosRecuperacion,
  generarSecreto,
  hashRecuperacion,
  hotp,
  otpauthUrl,
  verificarTotp,
} from "../lib/seguridad/totp";
import { construirCsp } from "../lib/seguridad/csp";
import { rolEfectivo, ROL_SUPERADMIN_PENDIENTE_2FA, VIGENCIA_2FA_MS } from "../auth.config";

// Secreto de los vectores del RFC 6238 (SHA-1): "12345678901234567890".
const RFC = base32Encode(Buffer.from("12345678901234567890"));

test("base32 ida y vuelta", () => {
  const b = Buffer.from("hola mundo, 2fa!");
  assert.deepEqual(base32Decode(base32Encode(b)), b);
  assert.equal(RFC, "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ");
  assert.equal(base32Decode(generarSecreto()).length, 20);
});

test("TOTP: vectores del RFC 6238 (6 dígitos)", () => {
  const casos: [number, string][] = [
    [59, "287082"],
    [1111111109, "081804"],
    [1111111111, "050471"],
    [1234567890, "005924"],
    [2000000000, "279037"],
  ];
  for (const [t, codigo] of casos) {
    assert.equal(hotp(base32Decode(RFC), Math.floor(t / 30)), codigo, `t=${t}`);
    assert.equal(verificarTotp(RFC, codigo, t * 1000), Math.floor(t / 30));
  }
});

test("TOTP: tolera un paso de desfase, no más", () => {
  const t = 1234567890 * 1000;
  assert.notEqual(verificarTotp(RFC, "005924", t + 30_000), null);
  assert.notEqual(verificarTotp(RFC, "005924", t - 30_000), null);
  assert.equal(verificarTotp(RFC, "005924", t + 90_000), null);
  assert.equal(verificarTotp(RFC, "000000", t), null);
  assert.equal(verificarTotp(RFC, "12345", t), null);
  assert.equal(verificarTotp(RFC, "abcdef", t), null);
});

test("otpauth URL", () => {
  const u = new URL(otpauthUrl("admin@x.com", "Costa Companion", RFC));
  assert.equal(u.protocol, "otpauth:");
  assert.equal(u.searchParams.get("secret"), RFC);
  assert.equal(u.searchParams.get("issuer"), "Costa Companion");
});

test("códigos de recuperación: únicos, formato y hash normalizado", () => {
  const cs = generarCodigosRecuperacion(10);
  assert.equal(new Set(cs).size, 10);
  for (const c of cs) assert.match(c, /^[a-z2-9]{5}-[a-z2-9]{5}$/);
  assert.equal(hashRecuperacion(cs[0]), hashRecuperacion(` ${cs[0].toUpperCase().replace("-", "")} `));
  assert.notEqual(hashRecuperacion(cs[0]), hashRecuperacion(cs[1]));
});

test("cifrado AES-GCM: ida y vuelta y detección de manipulación", () => {
  const k = derivarClave("secreto-de-prueba");
  const blob = cifrar("JBSWY3DPEHPK3PXP", k);
  assert.equal(descifrar(blob, k), "JBSWY3DPEHPK3PXP");
  assert.throws(() => descifrar(blob, derivarClave("otra")));
  const partes = blob.split(".");
  partes[3] = Buffer.from("manipulado").toString("base64url");
  assert.throws(() => descifrar(partes.join("."), k));
});

test("rol efectivo: superadmin sin 2FA vigente queda en espera", () => {
  const ahora = Date.now();
  assert.equal(rolEfectivo("superadmin", undefined), ROL_SUPERADMIN_PENDIENTE_2FA);
  assert.equal(rolEfectivo("superadmin", ahora - 1000), "superadmin");
  assert.equal(rolEfectivo("superadmin", ahora - VIGENCIA_2FA_MS - 1), ROL_SUPERADMIN_PENDIENTE_2FA);
  assert.equal(rolEfectivo("superadmin", ahora + 60_000), ROL_SUPERADMIN_PENDIENTE_2FA);
  assert.equal(rolEfectivo("superadmin", "1"), ROL_SUPERADMIN_PENDIENTE_2FA);
  assert.equal(rolEfectivo("acompanante", undefined), "acompanante");
  assert.equal(rolEfectivo(undefined, undefined), undefined);
});

test("CSP: nonce, sin unsafe-inline en scripts, sin eval en producción", () => {
  const csp = construirCsp("abc123");
  const script = csp.split("; ").find((d) => d.startsWith("script-src"))!;
  assert.match(script, /'nonce-abc123'/);
  assert.match(script, /'strict-dynamic'/);
  assert.doesNotMatch(script, /unsafe-inline|unsafe-eval/);
  assert.match(csp, /frame-ancestors 'none'/);
  assert.match(csp, /object-src 'none'/);
  assert.match(construirCsp("x", true), /'unsafe-eval'/);
});
