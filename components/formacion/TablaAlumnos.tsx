import Link from "next/link";
import type { FilaAlumno } from "@/lib/formacion/datos";
import { UNIDADES } from "@/lib/formacion/logica";
import { Etiqueta, FASE_TEXTO } from "./Basicos";

/** Tabla de alumnos; `extra` permite añadir controles por fila (admin). */
export function TablaAlumnos({
  alumnos,
  hrefAlumno,
  extra,
}: {
  alumnos: FilaAlumno[];
  hrefAlumno: (id: string) => string;
  extra?: (a: FilaAlumno) => React.ReactNode;
}) {
  if (alumnos.length === 0) return <p className="text-sm text-(--ink)/60">No hay alumnos.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-(--ink)/60 border-b" style={{ borderColor: "var(--line)" }}>
            <th className="py-2 pr-3">Alumno</th>
            <th className="py-2 pr-3">Unidades</th>
            <th className="py-2 pr-3">Fase</th>
            <th className="py-2 pr-3">Formador</th>
            {extra && <th className="py-2">Gestión</th>}
          </tr>
        </thead>
        <tbody>
          {alumnos.map((a) => (
            <tr key={a.profileId} className="border-b align-top" style={{ borderColor: "var(--line)" }}>
              <td className="py-2 pr-3">
                <Link href={hrefAlumno(a.profileId)} className="font-medium text-(--green) hover:underline">
                  {a.nombre ?? a.email ?? a.profileId}
                </Link>
                {a.nombre && a.email && <div className="text-xs text-(--ink)/60">{a.email}</div>}
              </td>
              <td className="py-2 pr-3">
                {a.aprobadas}/{UNIDADES.length}
              </td>
              <td className="py-2 pr-3">
                <Etiqueta tono={FASE_TEXTO[a.fase].tono}>{FASE_TEXTO[a.fase].texto}</Etiqueta>
              </td>
              <td className="py-2 pr-3">{a.formadorNombre ?? "—"}</td>
              {extra && <td className="py-2">{extra(a)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
