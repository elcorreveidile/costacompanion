'use server';

import { and, eq } from 'drizzle-orm';
import { sendMail } from '@/lib/mailer';
import { db } from '@/lib/db';
import { acompanantes } from '@/lib/db/schema';
import { escapeHtml } from '@/lib/email';
import { permitirPorIp } from '@/lib/seguridad/rateLimit';

const EMAIL_RE = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;

export async function enviarContacto(
  formData: FormData
): Promise<{ error?: string }> {
  const slug = (formData.get('slug') as string | null)?.trim();
  const nombre = (formData.get('nombre') as string | null)?.trim();
  const email = (formData.get('email') as string | null)?.trim();
  const mensaje = (formData.get('mensaje') as string | null)?.trim();

  if (!slug || !nombre || !email || !mensaje) {
    return { error: 'Todos los campos son obligatorios.' };
  }
  if (!EMAIL_RE.test(email) || email.length > 200) {
    return { error: 'El email no es válido.' };
  }
  if (nombre.length > 120 || mensaje.length > 5000) {
    return { error: 'El mensaje es demasiado largo.' };
  }
  // Formulario público: límite por IP contra el spam a los acompañantes.
  if (!(await permitirPorIp('contacto', 5, 60 * 60))) {
    return { error: 'Has enviado demasiados mensajes. Inténtalo más tarde.' };
  }

  // Todo lo que escribe el visitante se escapa antes de ir al HTML del correo.
  const nombreH = escapeHtml(nombre);
  const emailH = escapeHtml(email);
  const mensajeH = escapeHtml(mensaje);

  const [acomp] = await db
    .select({
      nombrePublico: acompanantes.nombrePublico,
      emailContacto: acompanantes.emailContacto,
    })
    .from(acompanantes)
    .where(and(eq(acompanantes.slug, slug), eq(acompanantes.activo, true)))
    .limit(1);

  if (!acomp?.emailContacto) {
    return { error: 'No se pudo enviar el mensaje. Inténtalo de nuevo.' };
  }

  try {
    await sendMail({
      to: acomp.emailContacto,
      replyTo: email,
      subject: `Nuevo contacto en tu perfil — ${acomp.nombrePublico}`,
      html: `
      <div style="font-family:sans-serif;max-width:600px;margin:0 auto;color:#1a2e25">
        <div style="background:#2C4A3B;padding:24px 32px;border-radius:12px 12px 0 0">
          <p style="color:#F7F4EF;margin:0;font-size:14px">Costa Companion</p>
        </div>
        <div style="background:#F7F4EF;padding:32px;border-radius:0 0 12px 12px;border:1px solid #e2ddd6;border-top:none">
          <h2 style="margin:0 0 20px;font-size:20px">Nuevo mensaje de contacto</h2>
          <p style="margin:0 0 8px"><strong>De:</strong> ${nombreH}</p>
          <p style="margin:0 0 8px"><strong>Email:</strong> <a href="mailto:${emailH}" style="color:#2C4A3B">${emailH}</a></p>
          <div style="margin:20px 0;padding:16px;background:#fff;border-radius:8px;border-left:4px solid #2C4A3B">
            <p style="margin:0;white-space:pre-wrap">${mensajeH}</p>
          </div>
          <p style="color:#888;font-size:12px;margin:24px 0 0">
            Para responder, usa el botón de respuesta de tu cliente de correo — el email irá directamente a ${emailH}.
          </p>
        </div>
      </div>
    `,
    });
  } catch (error) {
    console.error('enviarContacto Brevo error:', error);
    return { error: 'No se pudo enviar el mensaje. Por favor, inténtalo más tarde.' };
  }

  return {};
}
