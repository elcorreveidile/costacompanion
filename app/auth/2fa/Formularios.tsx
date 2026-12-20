"use client";

import { useActionState } from "react";
import {
  confirmarAlta2fa,
  enviarCodigoAlta2fa,
  verificar2fa,
  type Estado2faForm,
} from "@/lib/auth/dosFactoresActions";

const input =
  "w-full px-4 py-3 rounded-md border border-(--line) bg-(--bone) text-(--ink) text-lg tracking-widest focus:outline-none focus:ring-2 focus:ring-(--green)";
const boton =
  "w-full bg-(--green) hover:bg-(--green-deep) text-(--bone) font-medium py-3 px-4 rounded-md transition-colors duration-200 disabled:opacity-60";
const botonSec =
  "w-full bg-(--bone) hover:bg-(--bone-2) text-(--ink) font-medium py-3 px-4 rounded-md border border-(--line) transition-colors duration-200 disabled:opacity-60";

function Aviso({ msg }: { msg?: string }) {
  if (!msg) return null;
  return (
    <p
      role="alert"
      className="rounded-lg p-3 text-sm"
      style={{ background: "rgba(201,123,74,.1)", border: "1px solid rgba(201,123,74,.35)", color: "#7a3d12" }}
    >
      {msg}
    </p>
  );
}

export function VerificarForm({ redirectTo }: { redirectTo: string }) {
  const [estado, accion, pendiente] = useActionState<Estado2faForm, FormData>(verificar2fa, {});
  return (
    <form action={accion} className="space-y-5">
      <input type="hidden" name="redirect" value={redirectTo} />
      <div>
        <label htmlFor="codigo" className="block text-sm font-medium text-(--ink) mb-2">
          Código de 6 dígitos
        </label>
        <input
          id="codigo"
          name="codigo"
          inputMode="text"
          autoComplete="one-time-code"
          autoFocus
          required
          maxLength={32}
          className={input}
        />
        <p className="mt-2 text-xs text-(--ink) opacity-70">
          ¿No tienes acceso a la app? Escribe uno de tus códigos de recuperación
          (formato xxxxx-xxxxx). Cada uno sirve una sola vez.
        </p>
      </div>
      <Aviso msg={estado.error} />
      <button type="submit" disabled={pendiente} className={boton}>
        {pendiente ? "Comprobando…" : "Verificar"}
      </button>
    </form>
  );
}

export function AltaForm({
  qrSvg,
  secreto,
  enviado,
}: {
  qrSvg: string | null;
  secreto: string | null;
  enviado: boolean;
}) {
  const [envio, enviar, enviando] = useActionState<Estado2faForm, FormData>(enviarCodigoAlta2fa, {});
  const [alta, confirmar, confirmando] = useActionState<Estado2faForm, FormData>(confirmarAlta2fa, {});

  if (alta.codigos) return <CodigosRecuperacion codigos={alta.codigos} />;

  if (!secreto || !qrSvg) {
    return (
      <form action={enviar} className="space-y-5">
        <p className="text-sm text-(--ink)">
          Necesitarás una app de autenticación en el móvil (Google Authenticator,
          1Password, Authy, Microsoft Authenticator…). Para empezar, te enviamos un
          código de confirmación a tu email.
        </p>
        <Aviso msg={envio.error} />
        <button type="submit" disabled={enviando} className={boton}>
          {enviando ? "Enviando…" : "Enviar código a mi email"}
        </button>
      </form>
    );
  }

  return (
    <div className="space-y-6">
      {enviado && (
        <p className="text-sm text-(--green)">Te hemos enviado un código por email (caduca en 15 minutos).</p>
      )}
      <div>
        <p className="text-sm font-medium text-(--ink) mb-3">1. Escanea este QR con tu app de autenticación</p>
        <div
          className="mx-auto w-[220px] bg-white p-2 rounded"
          // SVG generado en el servidor por la librería qrcode (sin datos del usuario).
          dangerouslySetInnerHTML={{ __html: qrSvg }}
        />
        <p className="mt-3 text-xs text-(--ink) opacity-70 break-all">
          ¿No puedes escanearlo? Introduce esta clave a mano: <code className="font-mono">{secreto}</code>
        </p>
      </div>
      <form action={confirmar} className="space-y-4">
        <p className="text-sm font-medium text-(--ink)">2. Escribe los dos códigos</p>
        <div>
          <label htmlFor="codigoEmail" className="block text-sm text-(--ink) mb-1">Código del email</label>
          <input id="codigoEmail" name="codigoEmail" inputMode="numeric" pattern="\d{6}" maxLength={6} required className={input} />
        </div>
        <div>
          <label htmlFor="codigoTotp" className="block text-sm text-(--ink) mb-1">Código de la app</label>
          <input id="codigoTotp" name="codigoTotp" inputMode="numeric" pattern="\d{6}" maxLength={6} autoComplete="one-time-code" required className={input} />
        </div>
        <Aviso msg={alta.error} />
        <button type="submit" disabled={confirmando} className={boton}>
          {confirmando ? "Activando…" : "Activar"}
        </button>
      </form>
      <form action={enviar}>
        <Aviso msg={envio.error} />
        <button type="submit" disabled={enviando} className={botonSec}>
          {enviando ? "Enviando…" : "Enviar otro código"}
        </button>
      </form>
    </div>
  );
}

export function CodigosRecuperacion({ codigos, destino = "/admin" }: { codigos: string[]; destino?: string }) {
  return (
    <div className="space-y-5">
      <p className="text-sm text-(--ink)">
        <strong>Guarda estos códigos de recuperación</strong> en un sitio seguro (gestor de
        contraseñas o papel). Sirven para entrar si pierdes el móvil; cada uno vale una sola
        vez. No se volverán a mostrar.
      </p>
      <ul className="grid grid-cols-2 gap-2 font-mono text-base bg-(--bone) border border-(--line) rounded-md p-4">
        {codigos.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ul>
      <button
        type="button"
        className="w-full bg-(--bone) hover:bg-(--bone-2) text-(--ink) font-medium py-3 px-4 rounded-md border border-(--line)"
        onClick={() => navigator.clipboard?.writeText(codigos.join("\n"))}
      >
        Copiar códigos
      </button>
      <a href={destino} className="block text-center w-full bg-(--green) hover:bg-(--green-deep) text-(--bone) font-medium py-3 px-4 rounded-md">
        Ya los he guardado
      </a>
    </div>
  );
}
