'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { apuntarseListaCurso } from '@/lib/actions/solicitudAcompanante';
import { languageName, type Locale } from '@/lib/i18n/config';
import type { Dictionary } from '@/lib/i18n/dictionaries/es';

const IDIOMA_CODES = ['en', 'fr', 'de', 'nl', 'ru', 'uk', 'zh', 'ar', 'pt', 'it'];

const campo = 'w-full px-3 py-2.5 rounded-lg border text-sm outline-none focus:ring-1';
const estiloCampo = { background: 'var(--bone)', borderColor: 'rgba(247,244,239,0.3)', color: 'var(--ink)' };

interface Props {
  locale: Locale;
  t: Dictionary['paraAcompanantes']['curso'];
  campos: Dictionary['paraAcompanantes']['form'];
  privacidadHref: string;
}

export function FormListaCurso({ locale, t, campos, privacidadHref }: Props) {
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cajaRef = useRef<HTMLDivElement>(null);

  // Al enviar, la caja encoge y en el móvil la confirmación quedaba fuera de la vista.
  useEffect(() => {
    if (done) cajaRef.current?.scrollIntoView({ block: 'center' });
  }, [done]);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPending(true);
    setError(null);
    try {
      const res = await apuntarseListaCurso(new FormData(e.currentTarget));
      if (res.error) setError(res.error);
      else setDone(true);
    } catch {
      setError('No se pudo enviar. Inténtalo de nuevo.');
    }
    setPending(false);
  }

  return (
    <div ref={cajaRef} className="rounded-xl p-8" style={{ background: 'var(--green)', color: 'var(--bone)' }}>
      {done ? (
        <div role="status" className="text-center">
          <h3 className="font-display text-xl font-semibold mb-2">{t.okTitulo}</h3>
          <p className="text-sm" style={{ opacity: 0.8 }}>{t.okTexto}</p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <h3 className="font-display text-xl font-semibold mb-2">{t.listaTitulo}</h3>
            <p className="text-sm leading-relaxed" style={{ opacity: 0.8 }}>{t.listaTexto}</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <label className="block text-xs font-medium">
              <span className="block mb-1.5" style={{ opacity: 0.8 }}>{campos.nombre} *</span>
              <input name="nombre" required maxLength={150} type="text" autoComplete="name" placeholder={campos.nombrePlaceholder} className={campo} style={estiloCampo} />
            </label>
            <label className="block text-xs font-medium">
              <span className="block mb-1.5" style={{ opacity: 0.8 }}>{campos.email} *</span>
              <input name="email" required maxLength={200} type="email" autoComplete="email" placeholder={campos.emailPlaceholder} className={campo} style={estiloCampo} />
            </label>
          </div>
          <fieldset>
            <legend className="text-xs font-medium mb-2" style={{ opacity: 0.8 }}>{campos.idiomas}</legend>
            <div className="flex flex-wrap gap-x-4 gap-y-2">
              {IDIOMA_CODES.map((code) => (
                <label key={code} className="flex items-center gap-1.5 cursor-pointer text-sm">
                  <input type="checkbox" name="idioma" value={code} style={{ accentColor: 'var(--terra)' }} />
                  {languageName(code, locale)}
                </label>
              ))}
            </div>
          </fieldset>
          {error && <p role="alert" className="text-sm" style={{ color: '#ffc9b8' }}>{error}</p>}
          <button
            type="submit"
            disabled={pending}
            className="w-full sm:w-auto px-7 py-3 rounded-lg text-sm font-medium transition-opacity hover:opacity-80 disabled:opacity-50"
            style={{ background: 'var(--terra)', color: 'var(--bone)' }}
          >
            {pending ? campos.enviando : t.apuntarme}
          </button>
          <p className="text-xs" style={{ opacity: 0.75 }}>
            {t.nota}{' '}
            <Link href={privacidadHref} className="underline">{t.privacidad}</Link>
          </p>
        </form>
      )}
    </div>
  );
}
