import Link from "next/link";
import type { ReactNode } from "react";
import { LogoSymbol } from "@/components/icons/LogoSymbol";

/** HTML del curso (contenido propio del repositorio, de confianza). */
export function Prose({ html }: { html: string }) {
  return <div className="curso-prose" dangerouslySetInnerHTML={{ __html: html }} />;
}

/** Cabecera de marca para documentos y certificado. */
export function MarcaCurso({ subtitulo }: { subtitulo?: string }) {
  return (
    <div
      className="flex items-center gap-3 rounded-t-xl px-5 py-3"
      style={{ background: "var(--green)" }}
    >
      <LogoSymbol strokeColor="#F7F4EF" dotColor="#E0A877" className="h-8 w-8 shrink-0" />
      <div className="leading-tight">
        <p className="font-display text-base font-medium" style={{ color: "var(--bone)" }}>
          Costa Companion
        </p>
        <p className="text-xs" style={{ color: "rgba(247,244,239,0.75)" }}>
          {subtitulo ?? "Curso de formación de acompañantes lingüísticos"}
        </p>
      </div>
    </div>
  );
}

export function Tarjeta({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={`rounded-xl border p-5 shadow-sm ${className}`}
      style={{ background: "var(--bone-2)", borderColor: "var(--line)" }}
    >
      {children}
    </div>
  );
}

export function Etiqueta({
  children,
  tono = "neutro",
}: {
  children: ReactNode;
  tono?: "ok" | "aviso" | "neutro" | "error";
}) {
  const estilos = {
    ok: { background: "rgba(74,111,80,0.12)", color: "var(--green-deep)" },
    aviso: { background: "rgba(201,123,74,0.14)", color: "var(--terra)" },
    neutro: { background: "rgba(43,39,36,0.07)", color: "rgba(43,39,36,0.65)" },
    error: { background: "rgba(180,60,50,0.10)", color: "#b43c32" },
  }[tono];
  return (
    <span className="text-xs font-semibold px-2.5 py-1 rounded-full whitespace-nowrap" style={estilos}>
      {children}
    </span>
  );
}

export function BotonEnlace({
  href,
  children,
  secundario = false,
  externo = false,
}: {
  href: string;
  children: ReactNode;
  secundario?: boolean;
  externo?: boolean;
}) {
  const cls = "inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-opacity hover:opacity-85";
  const style = secundario
    ? { border: "1px solid var(--green)", color: "var(--green)" }
    : { background: "var(--green)", color: "var(--bone)" };
  if (externo) {
    return (
      <a href={href} className={cls} style={style} target="_blank" rel="noopener">
        {children}
      </a>
    );
  }
  return (
    <Link href={href} className={cls} style={style}>
      {children}
    </Link>
  );
}

export const FASE_TEXTO: Record<string, { texto: string; tono: "ok" | "aviso" | "neutro" | "error" }> = {
  unidades: { texto: "Unidades en curso", tono: "neutro" },
  sesion: { texto: "Pendiente de sesión en vivo", tono: "aviso" },
  evaluacion: { texto: "Pendiente de evaluación final", tono: "aviso" },
  correccion: { texto: "Evaluación en corrección", tono: "aviso" },
  certificado: { texto: "Curso superado", tono: "ok" },
};
