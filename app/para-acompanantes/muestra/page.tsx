import type { ReactNode } from 'react';
import { MarcaCurso, BotonEnlace, Prose, Tarjeta } from '@/components/formacion/Basicos';
import { leerMuestra, metaUnidad } from '@/lib/formacion/contenido';
import { getI18n } from '@/lib/i18n/server';
import { localePath } from '@/lib/i18n/config';

export const metadata = {
  title: 'Unidad de muestra: Hacienda y Seguridad Social',
  description: 'Lee gratis una unidad del curso de acompañantes lingüísticos de Costa Companion.',
};

// Preguntas propias de la muestra: las del test del curso no se publican.
const PREGUNTAS = [
  {
    pregunta:
      'Una carta dice: «Se le requiere para que, en el plazo de diez días hábiles, aporte los justificantes de la deducción». ¿Es una multa?',
    respuesta:
      'No. Es un requerimiento: Hacienda pide documentos. Pero tiene plazo, y no contestar sí puede acabar en sanción.',
  },
  {
    pregunta: 'El cliente tiene una notificación electrónica de Hacienda y no la abre. ¿Se para el plazo?',
    respuesta:
      'No. A los diez días naturales se da por rechazada y el procedimiento sigue como si la hubiera recibido.',
  },
  {
    pregunta: 'Olga te pregunta: «¿Y tú qué harías, alegar o pagar?». ¿Qué le contestas?',
    respuesta:
      'Que esa decisión es suya, con su asesor. Tú le explicas qué dice la carta, qué plazo hay y qué opciones menciona, y le ofreces pedir cita con la gestoría.',
  },
];

// PDF en public/muestra/ (npm run formacion:pdf -- muestra).
const DOCUMENTOS = [
  { archivo: 'modelo-030', titulo: 'Modelo 030: cambio de domicilio y datos en Hacienda' },
  { archivo: 'propuesta-liquidacion', titulo: 'Carta de Hacienda: propuesta de liquidación' },
  { archivo: 'solicitud-numero-seguridad-social', titulo: 'Solicitud del número de la Seguridad Social' },
  { archivo: 'vida-laboral', titulo: 'Informe de vida laboral comentado' },
];

function Desplegable({ titulo, abierto = false, children }: { titulo: string; abierto?: boolean; children: ReactNode }) {
  return (
    <details
      open={abierto}
      className="group rounded-xl border"
      style={{ background: 'var(--bone-2)', borderColor: 'var(--line)' }}
    >
      <summary
        className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 font-medium [&::-webkit-details-marker]:hidden"
        style={{ color: 'var(--green)' }}
      >
        {titulo}
        <span
          aria-hidden="true"
          className="shrink-0 text-xl leading-none transition-transform group-open:rotate-45"
          style={{ color: 'var(--terra)' }}
        >
          +
        </span>
      </summary>
      <div className="px-5 pb-5">{children}</div>
    </details>
  );
}

export default async function MuestraPage() {
  const { locale, dict } = await getI18n();
  const t = dict.paraAcompanantes.curso.muestra;
  const { secciones, cartaHtml } = leerMuestra();
  const unidad = metaUnidad('07');
  const lista = localePath(locale, '/para-acompanantes') + '#curso';

  return (
    <div className="min-h-screen" style={{ background: 'var(--bone)' }}>
      <section className="px-6 py-14 text-center" style={{ background: 'var(--green)' }}>
        <div className="mx-auto max-w-3xl">
          <p className="mb-3 text-sm font-medium" style={{ color: '#E0A877' }}>
            {t.etiqueta}
          </p>
          <h1
            lang="es"
            className="font-display text-3xl font-semibold sm:text-4xl"
            style={{ color: 'var(--bone)' }}
          >
            {unidad?.titulo}
          </h1>
          <p className="mt-4 text-base leading-relaxed" style={{ color: 'rgba(247,244,239,0.8)' }}>
            {t.intro}
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-3xl space-y-12 px-4 py-12 sm:px-6">
        <p
          className="rounded-lg border-l-4 px-4 py-3 text-sm leading-relaxed"
          style={{ borderColor: 'var(--terra)', background: 'rgba(201,123,74,0.07)', color: 'var(--ink)' }}
        >
          {t.aviso}
        </p>

        <section>
          <h2 className="font-display mb-4 text-2xl font-semibold" style={{ color: 'var(--green)' }}>
            {t.leccion}
          </h2>
          <div className="space-y-3" lang="es">
            {secciones.map((s, i) => (
              <Desplegable key={s.titulo} titulo={s.titulo} abierto={i === 0}>
                <Prose html={s.html} />
              </Desplegable>
            ))}
          </div>
        </section>

        <section id="documentos" className="scroll-mt-24">
          <h2 className="font-display mb-2 text-2xl font-semibold" style={{ color: 'var(--green)' }}>
            {t.documentos}
          </h2>
          <p className="mb-4 text-sm leading-relaxed" style={{ color: 'var(--ink)', opacity: 0.72 }}>
            {t.documentosTexto}
          </p>
          <div className="space-y-3">
            {DOCUMENTOS.map((d) => (
              <Tarjeta key={d.archivo} className="flex flex-wrap items-center justify-between gap-3">
                <p id={d.archivo} lang="es" className="font-medium" style={{ color: 'var(--green)' }}>
                  {d.titulo}
                </p>
                <div className="flex gap-2">
                  <BotonEnlace href={`/muestra/${d.archivo}.pdf`} externo>
                    {t.ver}
                  </BotonEnlace>
                  <a
                    href={`/muestra/${d.archivo}.pdf`}
                    download={`costacompanion-${d.archivo}.pdf`}
                    aria-describedby={d.archivo}
                    className="inline-flex items-center rounded-lg px-4 py-2 text-sm font-medium transition-opacity hover:opacity-85"
                    style={{ border: '1px solid var(--green)', color: 'var(--green)' }}
                  >
                    {t.descargar}
                  </a>
                </div>
              </Tarjeta>
            ))}
          </div>
        </section>

        <section>
          <h2 className="font-display mb-4 text-2xl font-semibold" style={{ color: 'var(--green)' }}>
            {t.carta}
          </h2>
          <div className="rounded-xl border" style={{ borderColor: 'var(--line)', background: '#fff' }} lang="es">
            <MarcaCurso subtitulo="Documento de formación, sin validez oficial" />
            <div className="px-4 py-4 sm:px-6">
              <Prose html={cartaHtml} />
            </div>
          </div>
        </section>

        <section>
          <h2 className="font-display mb-4 text-2xl font-semibold" style={{ color: 'var(--green)' }}>
            {t.prueba}
          </h2>
          <div className="space-y-3" lang="es">
            {PREGUNTAS.map((p) => (
              <Desplegable key={p.pregunta} titulo={p.pregunta}>
                <p className="text-sm leading-relaxed" style={{ color: 'var(--ink)' }}>
                  {p.respuesta}
                </p>
              </Desplegable>
            ))}
          </div>
        </section>

        <section
          className="rounded-xl border p-8 text-center"
          style={{ background: 'var(--bone-2)', borderColor: 'var(--line)' }}
        >
          <p className="mb-5 text-base" style={{ color: 'var(--ink)' }}>
            {t.cierre}
          </p>
          <BotonEnlace href={lista}>{dict.paraAcompanantes.curso.apuntarme}</BotonEnlace>
        </section>
      </div>
    </div>
  );
}
