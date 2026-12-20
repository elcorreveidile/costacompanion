import { leerEvaluacionFinalHtml, leerGuionSesionHtml } from "@/lib/formacion/contenido";
import { Etiqueta, Prose } from "./Basicos";

/** Guion de la sesión en vivo y evaluación final con solucionario (formadores). */
export function VistaSesion() {
  return (
    <div className="space-y-8">
      <Etiqueta tono="aviso">Solo para formadores</Etiqueta>
      <Prose html={leerGuionSesionHtml()} />
      <hr style={{ borderColor: "var(--line)" }} />
      <Prose html={leerEvaluacionFinalHtml(true)} />
    </div>
  );
}
