import { and, count, eq, isNull } from "drizzle-orm";
import Link from "next/link";
import type { ReactNode } from "react";
import { db } from "@/lib/db";
import { mensajes, profiles, acompanantes, reservas } from "@/lib/db/schema";
import { getSessionUser } from "@/lib/auth/session";
import { signOut } from "@/lib/auth/actions";
import { ActivarPush } from "@/components/push/ActivarPush";
import { accederPortalStripe, cancelarMiSuscripcion } from "@/lib/acompanante/billing";
import { modalidadCompatible } from "@/lib/precios";
import { RealtimeRefresher } from "@/components/RealtimeRefresher";
import { getI18n } from "@/lib/i18n/server";
import { localePath } from "@/lib/i18n/config";

type EstadoStripe = 'sin_suscripcion' | 'active' | 'past_due' | 'canceled' | 'trialing';

const STRIPE_BADGE: Record<EstadoStripe, { bg: string; color: string }> = {
  active:          { bg: 'rgba(74,111,80,0.12)',  color: 'var(--green-deep)' },
  trialing:        { bg: 'rgba(74,111,80,0.08)',  color: 'var(--green)' },
  past_due:        { bg: 'rgba(180,60,50,0.10)',  color: '#b43c32' },
  canceled:        { bg: 'rgba(43,39,36,0.08)',   color: 'rgba(43,39,36,0.5)' },
  sin_suscripcion: { bg: 'rgba(201,123,74,0.12)', color: 'var(--terra)' },
};

export const metadata = { title: 'Mi Panel — Acompañante | Costa Companion' };

export default async function AcompananteDashboard() {
  const sessionUser = await getSessionUser();
  if (!sessionUser) return null;

  const { locale, dict } = await getI18n();
  const t = dict.panelAcompanante;
  // Importes mostrados (autoajustables por env; el cobro real usa los price IDs de Stripe).
  const altaDisplay = process.env.NEXT_PUBLIC_PRICE_DISPLAY_ACOMP_ALTA ?? '49 €';
  const cuotaDisplay = process.env.NEXT_PUBLIC_PRICE_DISPLAY_ACOMP_CUOTA ?? '19 €';

  const [profile] = await db
    .select({ nombre: profiles.nombre, rol: profiles.rol })
    .from(profiles)
    .where(eq(profiles.id, sessionUser.id))
    .limit(1);

  const nombre = profile?.nombre || sessionUser.email;

  const [fichaData] = await db
    .select({
      slug: acompanantes.slug,
      stripe_customer_id: acompanantes.stripeCustomerId,
      stripe_subscription_status: acompanantes.stripeSubscriptionStatus,
      modalidades: acompanantes.modalidades,
    })
    .from(acompanantes)
    .where(eq(acompanantes.profileId, sessionUser.id))
    .limit(1);

  // Avisos del dashboard: mensajes sin leer y peticiones de gestión en cola
  // compatibles con las modalidades de la ficha (patrón de peticiones/page.tsx).
  const [noLeidos] = await db
    .select({ n: count() })
    .from(mensajes)
    .where(and(eq(mensajes.receptorId, sessionUser.id), eq(mensajes.leido, false)));

  const colaRows = await db
    .select({ modoGestion: reservas.modoGestion })
    .from(reservas)
    .where(
      and(
        isNull(reservas.acompananteId),
        eq(reservas.tipoReserva, "gestion"),
        eq(reservas.estado, "pendiente")
      )
    );
  const peticionesCola = colaRows.filter(
    (p) =>
      !!p.modoGestion &&
      modalidadCompatible(fichaData?.modalidades ?? null, p.modoGestion)
  ).length;

  const panelSections: Array<{
    href: string;
    title: string;
    description: string;
    icon: ReactNode;
    color: string;
    badge?: number;
    badgeLabel?: string;
  }> = [
    {
      href: '/acompanante/ficha',
      title: t.dashboard.cardFichaTitulo,
      description: t.dashboard.cardFichaDesc,
      icon: (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="white" strokeWidth={1.8}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
        </svg>
      ),
      color: 'var(--green)',
    },
    {
      href: '/acompanante/servicios',
      title: t.dashboard.cardServiciosTitulo,
      description: t.dashboard.cardServiciosDesc,
      icon: (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="white" strokeWidth={1.8}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" />
        </svg>
      ),
      color: 'var(--green-deep)',
    },
    {
      href: '/acompanante/disponibilidad',
      title: t.dashboard.cardDisponibilidadTitulo,
      description: t.dashboard.cardDisponibilidadDesc,
      icon: (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="white" strokeWidth={1.8}>
          <rect x="3" y="4" width="18" height="18" rx="2" />
          <path strokeLinecap="round" d="M16 2v4M8 2v4M3 10h18" />
        </svg>
      ),
      color: 'var(--terra)',
    },
    {
      href: '/acompanante/reservas',
      title: t.dashboard.cardReservasTitulo,
      description: t.dashboard.cardReservasDesc,
      icon: (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="white" strokeWidth={1.8}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
        </svg>
      ),
      color: 'var(--green)',
    },
    {
      href: '/acompanante/solicitudes',
      title: t.dashboard.cardSolicitudesTitulo,
      description: t.dashboard.cardSolicitudesDesc,
      icon: (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="white" strokeWidth={1.8}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" />
        </svg>
      ),
      color: 'var(--terra)',
    },
    {
      href: '/acompanante/peticiones',
      title: t.dashboard.cardPeticionesTitulo,
      description: t.dashboard.cardPeticionesDesc,
      badge: peticionesCola,
      badgeLabel: t.dashboard.badgePeticiones,
      icon: (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="white" strokeWidth={1.8}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" />
        </svg>
      ),
      color: 'var(--terra)',
    },
    {
      href: '/acompanante/mensajes',
      title: t.dashboard.cardMensajesTitulo,
      description: t.dashboard.cardMensajesDesc,
      badge: noLeidos?.n ?? 0,
      badgeLabel: t.dashboard.badgeMensajes,
      icon: (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="white" strokeWidth={1.8}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" />
        </svg>
      ),
      color: 'var(--green-deep)',
    },
    {
      href: '/acompanante/formacion',
      title: t.dashboard.cardFormacionTitulo,
      description: t.dashboard.cardFormacionDesc,
      icon: (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="white" strokeWidth={1.8}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 14l9-5-9-5-9 5 9 5zm0 0v6m-6.5-9.4V16c0 1.1 2.9 3 6.5 3s6.5-1.9 6.5-3v-5.4" />
        </svg>
      ),
      color: 'var(--terra)',
    },
  ];

  return (
    <div className="min-h-screen bg-(--bone)">
      <div className="max-w-4xl mx-auto px-4 py-12">
        <RealtimeRefresher />
        {/* Encabezado */}
        <div className="mb-8">
          <h1 className="font-display text-3xl font-semibold text-(--green) mb-2">
            {t.dashboard.bienvenido.replace('{nombre}', String(nombre ?? ''))}
          </h1>
          <p className="text-lg text-(--ink)/70">
            {t.dashboard.areaAcompanante}
          </p>
        </div>

        {/* Banner: ver web pública */}
        {fichaData?.slug && (
          <a
            href={localePath(locale, `/${fichaData.slug}`)}
            className="flex items-center justify-between gap-4 rounded-xl border px-6 py-4 mb-6 transition-opacity hover:opacity-80"
            style={{ background: 'var(--bone-2)', borderColor: 'var(--green)' }}
          >
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ background: 'var(--green)' }}>
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="white" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9" />
                </svg>
              </div>
              <div>
                <p className="text-sm font-medium text-(--green)">{t.dashboard.miPaginaPublica}</p>
                <p className="text-xs text-(--ink)/50">costacompanion.com/{fichaData.slug}</p>
              </div>
            </div>
            <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} style={{ color: 'var(--green)' }}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
            </svg>
          </a>
        )}

        {/* Cards de navegación */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-8">
          {panelSections.map((section) => (
            <Link
              key={section.href}
              href={localePath(locale, section.href)}
              className="group rounded-xl border p-6 shadow-sm transition-opacity hover:opacity-80"
              style={{ background: 'var(--bone-2)', borderColor: 'var(--line)' }}
            >
              <div
                className="w-10 h-10 rounded-lg flex items-center justify-center mb-4"
                style={{ background: section.color }}
              >
                {section.icon}
              </div>
              <h3 className="font-display text-lg font-medium text-(--green) mb-1 flex items-center gap-2 flex-wrap">
                {section.title}
                {!!section.badge && section.badge > 0 && (
                  <span
                    className="text-xs font-semibold px-2 py-0.5 rounded-full"
                    style={{ background: 'rgba(201,123,74,0.12)', color: 'var(--terra)' }}
                    title={section.badgeLabel}
                    aria-label={`${section.badge} ${section.badgeLabel ?? ''}`}
                  >
                    {section.badge}
                  </span>
                )}
              </h3>
              <p className="text-sm text-(--ink)/60">
                {section.description}
              </p>
            </Link>
          ))}
        </div>

        {/* Suscripción */}
        {fichaData && (() => {
          const estado = fichaData.stripe_subscription_status ?? 'sin_suscripcion';
          const badge = STRIPE_BADGE[estado] ?? STRIPE_BADGE.sin_suscripcion;
          return (
            <div className="bg-(--bone-2) rounded-xl p-6 shadow-sm border border-(--line) mb-4">
              <h3 className="font-medium text-(--green) mb-3">{t.dashboard.suscripcionTitulo}</h3>
              <div className="flex items-center justify-between gap-4 flex-wrap">
                <div className="flex items-center gap-3">
                  <span
                    className="text-sm font-medium px-3 py-1 rounded-full"
                    style={{ background: badge.bg, color: badge.color }}
                  >
                    {t.dashboard.estados[estado] ?? t.dashboard.estados.sin_suscripcion}
                  </span>
                  {estado === 'past_due' && (
                    <p className="text-sm" style={{ color: '#b43c32' }}>
                      {t.dashboard.pastDueAviso}
                    </p>
                  )}
                  {estado === 'sin_suscripcion' && (
                    <p className="text-sm text-(--ink)/60">
                      {t.dashboard.sinSuscripcionPre}<strong>{t.dashboard.sinSuscripcionStrong}</strong>{t.dashboard.sinSuscripcionPost.replace('{alta}', altaDisplay).replace('{cuota}', cuotaDisplay)}
                    </p>
                  )}
                </div>
                {fichaData.stripe_customer_id && (
                  <div className="flex gap-2 flex-wrap">
                    <form action={accederPortalStripe}>
                      <button
                        type="submit"
                        className="text-sm font-medium px-4 py-2 rounded-lg transition-opacity hover:opacity-80"
                        style={{ background: 'var(--green)', color: 'var(--bone)' }}
                      >
                        {t.dashboard.verFacturas}
                      </button>
                    </form>
                    {estado !== 'canceled' && (
                      <form
                        action={async () => {
                          'use server';
                          await cancelarMiSuscripcion();
                        }}
                      >
                        <button
                          type="submit"
                          className="text-sm px-4 py-2 rounded-lg border transition-opacity hover:opacity-70"
                          style={{ borderColor: '#b43c32', color: '#b43c32' }}
                          title={t.dashboard.cancelarSuscripcionTitle}
                        >
                          {t.dashboard.cancelarSuscripcion}
                        </button>
                      </form>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })()}

        {/* Información de cuenta */}
        <div className="bg-(--bone-2) rounded-lg p-6 shadow-sm border border-(--line) mb-4">
          <h3 className="font-medium text-(--green) mb-2">{t.dashboard.cuentaTitulo}</h3>
          <div className="text-sm text-(--ink)/70 space-y-1">
            <p>{t.shared.email}: {sessionUser.email}</p>
            <p>{t.shared.rol}: {t.shared.acompanante}</p>
            {profile?.nombre && <p>{t.shared.nombre}: {profile.nombre}</p>}
          </div>
        </div>

        {/* Acciones */}
        <div className="flex flex-col sm:flex-row gap-3">
          <ActivarPush
            labels={{
              activar: dict.notificaciones.activar,
              activadas: dict.notificaciones.activadas,
              error: dict.notificaciones.error,
            }}
          />
          <Link
            href={localePath(locale, "/profile")}
            className="inline-flex items-center justify-center px-5 py-2.5 rounded-lg font-medium text-sm transition-opacity hover:opacity-80"
            style={{ background: 'var(--terra)', color: 'var(--bone)' }}
          >
            {t.shared.verPerfil}
          </Link>
          <form action={signOut}>
            <button
              type="submit"
              className="inline-flex items-center justify-center px-5 py-2.5 rounded-lg border font-medium text-sm transition-opacity hover:opacity-70"
              style={{ borderColor: 'var(--line)', color: 'var(--ink)', background: 'transparent' }}
            >
              {t.shared.cerrarSesion}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
