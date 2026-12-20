import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, createVerify } from "node:crypto";
import {
  CANAL_ANDROID,
  construirJwt,
  construirMensaje,
  leerCuentaServicio,
} from "@/lib/push/fcmCore";

/** Núcleo puro del envío FCM: cuenta de servicio, JWT OAuth2 y mensaje v1. */

const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const pem = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
const cuentaJson = {
  type: "service_account",
  project_id: "costa-test",
  client_email: "fcm@costa-test.iam.gserviceaccount.com",
  private_key: pem,
};

function decodificar(parte: string) {
  return JSON.parse(Buffer.from(parte, "base64url").toString("utf8"));
}

describe("leerCuentaServicio", () => {
  it("acepta el JSON tal cual", () => {
    const c = leerCuentaServicio(JSON.stringify(cuentaJson));
    assert.equal(c?.project_id, "costa-test");
    assert.equal(c?.private_key, pem);
  });

  it("acepta el JSON en base64", () => {
    const b64 = Buffer.from(JSON.stringify(cuentaJson)).toString("base64");
    assert.equal(leerCuentaServicio(b64)?.client_email, cuentaJson.client_email);
  });

  it("restaura los saltos de línea pegados como \\n literales", () => {
    const pegado = JSON.stringify({ ...cuentaJson, private_key: pem.replace(/\n/g, "\\n") });
    assert.equal(leerCuentaServicio(pegado)?.private_key, pem);
  });

  it("devuelve null si falta o es inválida", () => {
    assert.equal(leerCuentaServicio(undefined), null);
    assert.equal(leerCuentaServicio("no-es-json"), null);
    assert.equal(leerCuentaServicio(JSON.stringify({ project_id: "x" })), null);
  });
});

describe("construirJwt", () => {
  it("firma RS256 verificable con los claims de FCM", () => {
    const c = leerCuentaServicio(JSON.stringify(cuentaJson))!;
    const jwt = construirJwt(c, 1_700_000_000);
    const [h, p, firma] = jwt.split(".");

    assert.deepEqual(decodificar(h), { alg: "RS256", typ: "JWT" });
    const claims = decodificar(p);
    assert.equal(claims.iss, cuentaJson.client_email);
    assert.equal(claims.scope, "https://www.googleapis.com/auth/firebase.messaging");
    assert.equal(claims.aud, "https://oauth2.googleapis.com/token");
    assert.equal(claims.exp - claims.iat, 3600);

    const ok = createVerify("RSA-SHA256")
      .update(`${h}.${p}`)
      .verify(publicKey, Buffer.from(firma, "base64url"));
    assert.ok(ok);
  });
});

describe("construirMensaje", () => {
  it("lleva notificación, url en data y canal Android", () => {
    const m = construirMensaje("tok", {
      title: "T",
      body: "B",
      url: "/cliente/reservas",
      tag: "reserva-1",
    }).message;
    assert.equal(m.token, "tok");
    assert.deepEqual(m.notification, { title: "T", body: "B" });
    assert.deepEqual(m.data, { url: "/cliente/reservas", tag: "reserva-1" });
    assert.equal(m.android.notification.channel_id, CANAL_ANDROID);
    assert.equal(m.android.notification.tag, "reserva-1");
    assert.deepEqual(m.apns.headers, { "apns-collapse-id": "reserva-1" });
  });

  it("sin tag no manda claves vacías (FCM exige strings en data)", () => {
    const m = construirMensaje("tok", { title: "T", body: "B", url: "/" }).message;
    assert.deepEqual(m.data, { url: "/" });
    assert.deepEqual(m.apns.headers, {});
    for (const v of Object.values(m.data)) assert.equal(typeof v, "string");
  });
});
