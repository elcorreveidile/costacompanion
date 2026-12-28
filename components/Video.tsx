'use client';
import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';

/**
 * Vídeo vertical (public/videos/<archivo>.mp4 y .jpg). Enseña la imagen fija y
 * no descarga el vídeo hasta que se pulsa. Al empezar uno se paran los demás.
 */
export function Video({
  archivo,
  titulo,
  reproducir,
  idioma,
}: {
  archivo: string;
  titulo: string;
  /** Texto de «Reproducir» en el idioma de la página. */
  reproducir: string;
  idioma?: string;
}) {
  const [visto, setVisto] = useState(false);
  const ref = useRef<HTMLVideoElement>(null);

  // El botón desaparece al pulsarlo: el foco del teclado pasa al vídeo.
  useEffect(() => {
    if (visto) ref.current?.focus({ preventScroll: true });
  }, [visto]);

  function alReproducir() {
    document.querySelectorAll('video').forEach((v) => {
      if (v !== ref.current) v.pause();
    });
  }

  return (
    <div
      className="relative mx-auto aspect-[9/16] w-full max-w-[280px] overflow-hidden rounded-2xl"
      style={{ background: 'var(--green)' }}
    >
      {visto ? (
        <video
          ref={ref}
          src={`/videos/${archivo}.mp4`}
          poster={`/videos/${archivo}.jpg`}
          controls
          autoPlay
          playsInline
          lang={idioma}
          aria-label={titulo}
          onPlay={alReproducir}
          className="h-full w-full object-cover"
        />
      ) : (
        <button
          type="button"
          onClick={() => setVisto(true)}
          aria-label={`${reproducir}: ${titulo}`}
          className="group absolute inset-0 h-full w-full cursor-pointer"
        >
          <Image src={`/videos/${archivo}.jpg`} alt="" fill sizes="280px" className="object-cover" />
          <span className="absolute inset-x-0 bottom-[7%] flex justify-center">
            <span
              className="flex h-14 w-14 items-center justify-center rounded-full shadow-lg transition-transform group-hover:scale-105"
              style={{ background: 'var(--bone)', color: 'var(--green)' }}
            >
              <svg className="ml-1 h-6 w-6" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M7 4.5v15l13-7.5z" />
              </svg>
            </span>
          </span>
        </button>
      )}
    </div>
  );
}
