import Image from 'next/image';
import { FormAcompanante } from './FormAcompanante';
import { FormListaCurso } from './FormListaCurso';
import { Video } from '@/components/Video';
import { BotonEnlace } from '@/components/formacion/Basicos';
import { getI18n } from '@/lib/i18n/server';
import { localePath } from '@/lib/i18n/config';

export const metadata = {
  title: 'Para acompañantes lingüísticos | Costa Companion',
  description: 'Únete a la red de acompañantes lingüísticos de Costa Companion en la Costa del Sol.',
};

const waNum = process.env.NEXT_PUBLIC_WHATSAPP ?? '';
const waHref = waNum ? `https://wa.me/${waNum.replace(/\D/g, '')}` : '#';

// Mismas variables que el panel del acompañante (/acompanante).
const altaDisplay = process.env.NEXT_PUBLIC_PRICE_DISPLAY_ACOMP_ALTA ?? '49 €';
const cuotaDisplay = process.env.NEXT_PUBLIC_PRICE_DISPLAY_ACOMP_CUOTA ?? '19 €';

export default async function ParaAcompanantesPage() {
  const { locale, dict } = await getI18n();
  const t = dict.paraAcompanantes;
  const COMO_FUNCIONA = t.comoFunciona.items;
  return (
    <div className="min-h-screen" style={{ background: 'var(--bone)' }}>
      {/* Hero */}
      <section className="relative py-20 px-6 text-center overflow-hidden" style={{ background: 'var(--green)' }}>
        <Image
          src="/images/palmeras-atardecer.jpg"
          alt="Palmeras al atardecer en la Costa del Sol"
          fill
          className="object-cover"
          style={{ opacity: 0.3 }}
        />
        <div
          className="absolute inset-0"
          style={{ background: 'linear-gradient(to bottom, rgba(28,50,38,0.45) 0%, rgba(28,50,38,0.8) 100%)' }}
        />
        <div className="relative z-10 max-w-3xl mx-auto">
          <h1
            className="font-display text-4xl sm:text-5xl font-semibold mb-4"
            style={{ color: 'var(--bone)' }}
          >
            {t.hero.h1}
          </h1>
          <p className="text-base sm:text-lg leading-relaxed" style={{ color: 'rgba(247,244,239,0.8)' }}>
            {t.hero.subtitle}
          </p>
        </div>
      </section>

      <div className="max-w-3xl mx-auto px-6 py-16 space-y-16">

        {/* Cómo funciona para ti */}
        <section>
          <h2 className="font-display text-2xl font-semibold mb-8" style={{ color: 'var(--green)' }}>
            {t.comoFunciona.h2}
          </h2>
          <div className="space-y-6">
            {COMO_FUNCIONA.map((item) => (
              <div key={item.titulo} className="flex gap-4">
                <div
                  className="mt-1.5 w-2 h-2 rounded-full shrink-0"
                  style={{ background: 'var(--terra)' }}
                />
                <div>
                  <span className="font-medium text-sm" style={{ color: 'var(--green)' }}>
                    {item.titulo}
                  </span>{' '}
                  <span className="text-sm leading-relaxed" style={{ color: 'var(--ink)', opacity: 0.72 }}>
                    {item.texto}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Qué pedimos */}
        <section
          className="rounded-xl border p-8"
          style={{ background: 'var(--bone-2)', borderColor: 'var(--line)' }}
        >
          <h2 className="font-display text-xl font-semibold mb-4" style={{ color: 'var(--green)' }}>
            {t.quePedimos.h2}
          </h2>
          <p className="text-sm leading-relaxed" style={{ color: 'var(--ink)', opacity: 0.72 }}>
            {t.quePedimos.texto}
          </p>
        </section>

        {/* Curso: destino del reel (/para-acompanantes#curso) */}
        <section id="curso" className="scroll-mt-24">
          <h2 className="font-display text-2xl font-semibold mb-3" style={{ color: 'var(--green)' }}>
            {t.curso.h2}
          </h2>
          <p className="text-sm leading-relaxed mb-6" style={{ color: 'var(--ink)', opacity: 0.72 }}>
            {t.curso.texto}
          </p>
          <div className="mb-8 grid items-center gap-8 sm:grid-cols-[1fr_240px]">
            <ul className="space-y-3">
              {t.curso.puntos.map((punto) => (
                <li key={punto} className="flex gap-4">
                  <span className="mt-1.5 w-2 h-2 rounded-full shrink-0" style={{ background: 'var(--terra)' }} />
                  <span className="text-sm leading-relaxed" style={{ color: 'var(--ink)', opacity: 0.72 }}>
                    {punto.replace('{alta}', altaDisplay).replace('{cuota}', cuotaDisplay)}
                  </span>
                </li>
              ))}
            </ul>
            <div>
              <Video
                archivo="hablas-hacienda"
                titulo="¿Hablas Hacienda?"
                reproducir={dict.home.videos.reproducir}
                idioma="es"
              />
              <p className="mt-3 text-center text-xs" style={{ color: 'var(--ink)', opacity: 0.65 }}>
                {dict.home.videos.reelIa}
              </p>
            </div>
          </div>
          <div className="mb-8">
            <BotonEnlace href={localePath(locale, '/para-acompanantes/muestra')} secundario>
              {t.curso.muestra.enlace}
            </BotonEnlace>
          </div>
          <FormListaCurso
            locale={locale}
            t={t.curso}
            campos={t.form}
            privacidadHref={localePath(locale, '/legal/privacidad')}
          />
        </section>

        {/* Cómo entrar */}
        <section>
          <h2 className="font-display text-2xl font-semibold mb-3" style={{ color: 'var(--green)' }}>
            {t.comoEntrar.h2}
          </h2>
          <p className="text-sm leading-relaxed mb-8" style={{ color: 'var(--ink)', opacity: 0.72 }}>
            {t.comoEntrar.texto}
          </p>
          <FormAcompanante waHref={waHref} locale={locale} t={t.form} />
        </section>
      </div>
    </div>
  );
}
