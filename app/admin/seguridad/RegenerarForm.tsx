"use client";

import { useActionState } from "react";
import { regenerarCodigos2fa, type Estado2faForm } from "@/lib/auth/dosFactoresActions";
import { CodigosRecuperacion } from "@/app/auth/2fa/Formularios";

export function RegenerarForm() {
  const [estado, accion, pendiente] = useActionState<Estado2faForm, FormData>(regenerarCodigos2fa, {});
  if (estado.codigos) return <CodigosRecuperacion codigos={estado.codigos} destino="/admin/seguridad" />;
  return (
    <form action={accion} className="space-y-3 pt-4 border-t border-(--line)">
      <p className="text-sm text-(--ink)">
        Generar códigos nuevos invalida todos los anteriores. Confirma con el código de tu app.
      </p>
      <input
        name="codigo"
        inputMode="numeric"
        pattern="\d{6}"
        maxLength={6}
        required
        autoComplete="one-time-code"
        placeholder="123456"
        className="w-full px-4 py-3 rounded-md border border-(--line) bg-(--bone) text-(--ink) text-lg tracking-widest"
      />
      {estado.error && (
        <p role="alert" className="text-sm" style={{ color: "#7a3d12" }}>{estado.error}</p>
      )}
      <button
        type="submit"
        disabled={pendiente}
        className="w-full bg-(--green) hover:bg-(--green-deep) text-(--bone) font-medium py-3 px-4 rounded-md disabled:opacity-60"
      >
        {pendiente ? "Generando…" : "Generar códigos nuevos"}
      </button>
    </form>
  );
}
