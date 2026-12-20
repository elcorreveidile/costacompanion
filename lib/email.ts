import { sendMail, MAIL_FROM } from '@/lib/mailer';
import { isLocale, type Locale } from '@/lib/i18n/config';
import * as S from '@/lib/email/emailStrings';

const FROM = MAIL_FROM;
const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://costacompanion.com';

/** Idioma del destinatario, con fallback a español. */
function loc(idioma?: string): Locale {
  return isLocale(idioma) ? idioma : 'es';
}

/** Escapa texto para interpolarlo en HTML (nombres, mensajes… vienen del usuario). */
export function escapeHtml(v: string): string {
  return v
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Copia de `opts` con todos los strings escapados, para usar SOLO dentro del HTML. */
function escHtml<T extends object>(opts: T): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(opts)) {
    out[k] = typeof v === 'string' ? escapeHtml(v) : v;
  }
  return out as T;
}

function html(body: string) {
  return `<div style="font-family:sans-serif;max-width:600px;margin:0 auto;color:#1a2e25">
    <div style="background:#2C4A3B;padding:20px 28px;border-radius:12px 12px 0 0">
      <p style="color:#F7F4EF;margin:0;font-size:13px;font-weight:600">Costa Companion</p>
    </div>
    <div style="background:#F7F4EF;padding:28px 28px 24px;border-radius:0 0 12px 12px;border:1px solid #e2ddd6;border-top:none">
      ${body}
      <hr style="border:none;border-top:1px solid #e2ddd6;margin:24px 0 14px">
      <p style="color:#bbb;font-size:11px;margin:0">
        Costa Companion · <a href="${SITE}" style="color:#2C4A3B;text-decoration:none">${SITE}</a>
      </p>
    </div>
  </div>`;
}

function btn(label: string, href: string) {
  return `<a href="${href}" style="display:inline-block;margin-top:18px;padding:11px 22px;background:#2C4A3B;color:#F7F4EF;border-radius:8px;text-decoration:none;font-size:14px;font-weight:500">${label}</a>`;
}

// ── Acceso (enlace mágico) ─────────────────────────────────────────────────────

/**
 * Correo del enlace mágico de Auth.js, con la marca Costa Companion.
 * A diferencia del resto, NO captura el error: si el envío falla, Auth.js debe
 * enterarse para mostrar el aviso al usuario.
 */
export async function emailMagicLink(opts: {
  to: string;
  url: string;
  idioma?: string;
}) {
  const h = escHtml(opts);
  const t = S.magicLink[loc(opts.idioma)];
  await sendMail({
    from: FROM,
    to: [opts.to],
    subject: t.subject,
    html: html(`
      <h2 style="margin:0 0 14px;font-size:20px">${t.heading}</h2>
      <p>${t.intro}</p>
      <p style="color:#555;font-size:13px">${t.security}</p>
      ${btn(t.button, h.url)}
      <p style="color:#888;font-size:12px;word-break:break-all;margin-top:18px">
        ${t.fallback}<br>${h.url}
      </p>
      <p style="color:#999;font-size:12px;margin-top:14px">${t.ignore}</p>
    `),
  });
}

// ── Segundo factor (superadmin) ───────────────────────────────────────────────

/**
 * Código para confirmar el alta del segundo factor. Solo superadmin; en
 * español. NO captura el error: la acción debe saber si no salió.
 */
export async function emailCodigoAlta2fa(opts: { to: string; codigo: string }) {
  const h = escHtml(opts);
  await sendMail({
    from: FROM,
    to: [opts.to],
    subject: 'Código para activar la verificación en dos pasos',
    html: html(`
      <h2 style="margin:0 0 14px;font-size:20px">Activar la verificación en dos pasos</h2>
      <p>Introduce este código en la pantalla de activación. Caduca en 15 minutos.</p>
      <p style="font-size:28px;font-weight:700;letter-spacing:6px;margin:18px 0">${h.codigo}</p>
      <p style="color:#999;font-size:12px;margin-top:14px">Si no lo has pedido tú, alguien conoce tu acceso: cambia tu PIN y revisa tu cuenta.</p>
    `),
  });
}

// ── Reservas ──────────────────────────────────────────────────────────────────

export async function emailNuevaReserva(opts: {
  toEmail: string;            // email del acompañante
  clienteNombre: string;
  acompananteNombre: string;
  fechaStr: string;
  servicioNombre?: string;
  idioma?: string;            // idioma del acompañante
}) {
  const h = escHtml(opts);
  const t = S.nuevaReserva[loc(opts.idioma)];
  await sendMail({
    from: FROM,
    to: [opts.toEmail],
    subject: t.subject({ acompananteNombre: opts.acompananteNombre }),
    html: html(`
      <h2 style="margin:0 0 14px;font-size:20px">${t.heading}</h2>
      <p>${t.intro({ clienteNombre: h.clienteNombre })}</p>
      <ul style="padding-left:18px;line-height:1.8">
        ${h.servicioNombre ? `<li><strong>${t.labelServicio}</strong> ${h.servicioNombre}</li>` : ''}
        <li><strong>${t.labelFecha}</strong> ${h.fechaStr}</li>
      </ul>
      ${btn(t.button, `${SITE}/acompanante/reservas`)}
    `),
  }).catch(console.error);
}

export async function emailReservaConfirmada(opts: {
  toEmail: string;            // email del cliente
  clienteNombre: string;
  acompananteNombre: string;
  acompananteSlug: string;
  fechaStr: string;
  importeStr?: string;        // p. ej. «58,50 €» — solo gestiones con tarjeta
  idioma?: string;            // idioma del cliente
}) {
  const h = escHtml(opts);
  const t = S.reservaConfirmada[loc(opts.idioma)];
  await sendMail({
    from: FROM,
    to: [opts.toEmail],
    subject: t.subject({ acompananteNombre: opts.acompananteNombre }),
    html: html(`
      <h2 style="margin:0 0 14px;font-size:20px">${t.heading}</h2>
      <p>${t.intro({ clienteNombre: h.clienteNombre, acompananteNombre: h.acompananteNombre })}</p>
      <ul style="padding-left:18px;line-height:1.8">
        <li><strong>${t.labelFecha}</strong> ${h.fechaStr}</li>
        ${h.importeStr ? `<li><strong>${t.labelImporte}</strong> ${h.importeStr}</li>` : ''}
      </ul>
      <p style="color:#555;font-size:13px">${t.note}</p>
      ${btn(t.button, `${SITE}/cliente/reservas`)}
    `),
  }).catch(console.error);
}

export async function emailReservaCancelada(opts: {
  toEmail: string;
  clienteNombre: string;
  acompananteNombre: string;
  fechaStr: string;
  importeReembolsadoStr?: string;  // presente solo si hay reembolso (tarjeta)
  idioma?: string;                 // idioma del cliente
}) {
  const h = escHtml(opts);
  const t = S.reservaCancelada[loc(opts.idioma)];
  await sendMail({
    from: FROM,
    to: [opts.toEmail],
    subject: t.subject({ acompananteNombre: opts.acompananteNombre }),
    html: html(`
      <h2 style="margin:0 0 14px;font-size:20px">${t.heading}</h2>
      <p>${t.intro({ clienteNombre: h.clienteNombre, acompananteNombre: h.acompananteNombre, fechaStr: h.fechaStr })}</p>
      <ul style="padding-left:18px;line-height:1.8">
        <li><strong>${t.labelFecha}</strong> ${h.fechaStr}</li>
        ${h.importeReembolsadoStr ? `<li><strong>${t.labelReembolso}</strong> ${h.importeReembolsadoStr}</li>` : ''}
      </ul>
      <p style="color:#555;font-size:13px">${t.note}</p>
      ${btn(t.button, `${SITE}/directorio`)}
    `),
  }).catch(console.error);
}

export async function emailReservaRechazada(opts: {
  toEmail: string;
  clienteNombre: string;
  acompananteNombre: string;
  acompananteSlug: string;
  fechaStr: string;
  idioma?: string;            // idioma del cliente
}) {
  const h = escHtml(opts);
  const t = S.reservaRechazada[loc(opts.idioma)];
  await sendMail({
    from: FROM,
    to: [opts.toEmail],
    subject: t.subject({ acompananteNombre: opts.acompananteNombre }),
    html: html(`
      <h2 style="margin:0 0 14px;font-size:20px">${t.heading}</h2>
      <p>${t.intro({ clienteNombre: h.clienteNombre, acompananteNombre: h.acompananteNombre, fechaStr: h.fechaStr })}</p>
      <p style="color:#555;font-size:13px">${t.note}</p>
      ${btn(t.button, `${SITE}/directorio`)}
    `),
  }).catch(console.error);
}

/**
 * Aviso interno al equipo (ADMIN_EMAIL) de cada reserva de gestión nueva.
 * Uso interno: texto solo en español, sin catálogo ×7. Si ADMIN_EMAIL no está
 * definida, sale silenciosamente (la funcionalidad no depende de este correo).
 */
export async function emailReservaAdmin(opts: {
  modoGestion: string;
  tipoGestionKey: string | null;
  fechaStr: string;
  zona: string | null;
  metodoPago: string;
  enCola: boolean;
  acompananteNombre?: string;
  clienteNombre: string;
}) {
  const h = escHtml(opts);
  const to = process.env.ADMIN_EMAIL;
  if (!to) return;
  await sendMail({
    from: FROM,
    to: [to],
    subject: 'Costa Companion · Nueva reserva de gestión',
    html: html(`
      <h2 style="margin:0 0 14px;font-size:20px">Nueva reserva de gestión</h2>
      <ul style="padding-left:18px;line-height:1.8">
        <li><strong>Modo</strong> ${h.modoGestion}</li>
        ${h.tipoGestionKey ? `<li><strong>Tipo</strong> ${h.tipoGestionKey}</li>` : ''}
        <li><strong>Fecha</strong> ${h.fechaStr}</li>
        ${h.zona ? `<li><strong>Zona</strong> ${h.zona}</li>` : ''}
        <li><strong>Pago</strong> ${h.metodoPago}</li>
        <li><strong>Estado</strong> ${h.enCola ? 'En cola (sin asignar)' : `Asignada a ${h.acompananteNombre ?? '—'}`}</li>
        <li><strong>Cliente</strong> ${h.clienteNombre}</li>
      </ul>
      ${btn('Ver reservas', `${SITE}/admin/reservas`)}
    `),
  }).catch(console.error);
}

/**
 * Recordatorio 24 h (cron horario): push + este correo. Se envía una sola vez
 * por reserva (dedupe atómico en el cron).
 */
export async function emailRecordatorioReserva(opts: {
  toEmail: string;
  clienteNombre: string;
  acompananteNombre: string;
  fechaStr: string;
  idioma?: string; // idioma del cliente
}) {
  const h = escHtml(opts);
  const t = S.recordatorio[loc(opts.idioma)];
  await sendMail({
    from: FROM,
    to: [opts.toEmail],
    subject: t.subject,
    html: html(`
      <h2 style="margin:0 0 14px;font-size:20px">${t.heading}</h2>
      <p>${t.intro({ clienteNombre: h.clienteNombre, acompananteNombre: h.acompananteNombre, fechaStr: h.fechaStr })}</p>
      <p style="color:#555;font-size:13px">${t.note}</p>
      ${btn(t.button, `${SITE}/cliente/reservas`)}
    `),
  }).catch(console.error);
}

// ── Solicitudes ───────────────────────────────────────────────────────────────

export async function emailNuevaSolicitud(opts: {
  toEmail: string;
  clienteNombre: string;
  acompananteNombre: string;
  descripcion: string;
  idioma?: string;            // idioma del acompañante
}) {
  const h = escHtml(opts);
  const t = S.nuevaSolicitud[loc(opts.idioma)];
  await sendMail({
    from: FROM,
    to: [opts.toEmail],
    subject: t.subject({ acompananteNombre: opts.acompananteNombre }),
    html: html(`
      <h2 style="margin:0 0 14px;font-size:20px">${t.heading}</h2>
      <p>${t.intro({ clienteNombre: h.clienteNombre })}</p>
      <div style="margin:12px 0;padding:14px 16px;background:#fff;border-radius:8px;border-left:4px solid #2C4A3B;font-size:14px;color:#333;line-height:1.6">
        ${h.descripcion}
      </div>
      ${btn(t.button, `${SITE}/acompanante/solicitudes`)}
    `),
  }).catch(console.error);
}

export async function emailSolicitudAceptada(opts: {
  toEmail: string;
  clienteNombre: string;
  acompananteNombre: string;
  acompananteSlug: string;
  precio?: number | null;
  idioma?: string;            // idioma del cliente
}) {
  const h = escHtml(opts);
  const t = S.solicitudAceptada[loc(opts.idioma)];
  await sendMail({
    from: FROM,
    to: [opts.toEmail],
    subject: t.subject({ acompananteNombre: opts.acompananteNombre }),
    html: html(`
      <h2 style="margin:0 0 14px;font-size:20px">${t.heading}</h2>
      <p>${t.intro({ clienteNombre: h.clienteNombre, acompananteNombre: h.acompananteNombre })}</p>
      ${h.precio != null ? `<p style="font-size:18px;font-weight:600;color:#2C4A3B">${t.precio({ precio: h.precio })}</p>` : ''}
      <p style="color:#555;font-size:13px">${t.note}</p>
      ${btn(t.button, `${SITE}/cliente/solicitudes`)}
    `),
  }).catch(console.error);
}

export async function emailSolicitudRechazada(opts: {
  toEmail: string;
  clienteNombre: string;
  acompananteNombre: string;
  idioma?: string;            // idioma del cliente
}) {
  const h = escHtml(opts);
  const t = S.solicitudRechazada[loc(opts.idioma)];
  await sendMail({
    from: FROM,
    to: [opts.toEmail],
    subject: t.subject({ acompananteNombre: opts.acompananteNombre }),
    html: html(`
      <h2 style="margin:0 0 14px;font-size:20px">${t.heading}</h2>
      <p>${t.intro({ clienteNombre: h.clienteNombre, acompananteNombre: h.acompananteNombre })}</p>
      <p style="color:#555;font-size:13px">${t.note}</p>
      ${btn(t.button, `${SITE}/directorio`)}
    `),
  }).catch(console.error);
}

// ── Cola C1: peticiones sin acompañante ───────────────────────────────────────

/** Al crear la petición en cola: aviso al cliente (gratis hasta asignar). */
export async function emailPeticionRecibida(opts: {
  toEmail: string;           // email del cliente
  clienteNombre: string;
  idioma?: string;           // idioma del cliente
}) {
  const h = escHtml(opts);
  const t = S.peticionRecibida[loc(opts.idioma)];
  await sendMail({
    from: FROM,
    to: [opts.toEmail],
    subject: t.subject,
    html: html(`
      <h2 style="margin:0 0 14px;font-size:20px">${t.heading}</h2>
      <p>${t.intro({ clienteNombre: h.clienteNombre })}</p>
      <p style="color:#555;font-size:13px">${t.note}</p>
      ${btn(t.button, `${SITE}/cliente/reservas`)}
    `),
  }).catch(console.error);
}

/** Al asignar: precio exacto + instrucciones de pago al cliente. */
export async function emailPeticionAsignada(opts: {
  toEmail: string;           // email del cliente
  clienteNombre: string;
  acompananteNombre: string;
  fechaStr: string;
  importeStr: string;        // p. ej. «58,50 €»
  idioma?: string;           // idioma del cliente
}) {
  const h = escHtml(opts);
  const t = S.peticionAsignada[loc(opts.idioma)];
  await sendMail({
    from: FROM,
    to: [opts.toEmail],
    subject: t.subject({ acompananteNombre: opts.acompananteNombre }),
    html: html(`
      <h2 style="margin:0 0 14px;font-size:20px">${t.heading}</h2>
      <p>${t.intro({ clienteNombre: h.clienteNombre, acompananteNombre: h.acompananteNombre, fechaStr: h.fechaStr })}</p>
      <ul style="padding-left:18px;line-height:1.8">
        <li><strong>${t.labelFecha}</strong> ${h.fechaStr}</li>
        <li><strong>${t.labelImporte}</strong> ${h.importeStr}</li>
      </ul>
      <p style="color:#555;font-size:13px">${t.note}</p>
      ${btn(t.button, `${SITE}/cliente/reservas`)}
    `),
  }).catch(console.error);
}

/** El acompañante liberó la petición: vuelve a la cola (sin importe, sin cobro). */
export async function emailPeticionLiberada(opts: {
  toEmail: string;           // email del cliente
  clienteNombre: string;
  acompananteNombre: string;
  fechaStr: string;
  idioma?: string;           // idioma del cliente
}) {
  const h = escHtml(opts);
  const t = S.peticionLiberada[loc(opts.idioma)];
  await sendMail({
    from: FROM,
    to: [opts.toEmail],
    subject: t.subject({ acompananteNombre: opts.acompananteNombre }),
    html: html(`
      <h2 style="margin:0 0 14px;font-size:20px">${t.heading}</h2>
      <p>${t.intro({ clienteNombre: h.clienteNombre, acompananteNombre: h.acompananteNombre, fechaStr: h.fechaStr })}</p>
      <p style="color:#555;font-size:13px">${t.note}</p>
      ${btn(t.button, `${SITE}/cliente/reservas`)}
    `),
  }).catch(console.error);
}

// ── Mensajes (Chat interno) ───────────────────────────────────────────────────────

export async function notificarNuevoMensaje(opts: {
  receptorEmail: string;
  receptorNombre: string;
  emisorNombre: string;
  idioma?: string; // es, en, fr, de, nl, ru, uk
}) {
  const h = escHtml(opts);
  const t = S.nuevoMensaje[loc(opts.idioma)];

  // La URL del chat es siempre la de la plataforma; ambos roles llegan aquí.
  const chatUrl = `${SITE}/cliente/mensajes`;

  await sendMail({
    from: FROM,
    to: [opts.receptorEmail],
    subject: t.subject,
    html: html(`
      <h2 style="margin:0 0 14px;font-size:20px">${t.subject}</h2>
      <p>${t.intro({ receptorNombre: h.receptorNombre, emisorNombre: h.emisorNombre })}</p>
      <p style="color:#555;font-size:13px">${t.note}</p>
      ${btn(t.button, chatUrl)}
    `),
  }).catch(console.error);
}
