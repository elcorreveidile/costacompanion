import { and, count, eq, isNull } from "drizzle-orm";
import Link from "next/link";
import { db } from "@/lib/db";
import { profiles, reservas } from "@/lib/db/schema";
import { getSessionUser } from "@/lib/auth/session";
import { signOut } from "@/lib/auth/actions";
import { contarCandidaturasSinLeer } from "@/components/admin/Candidaturas";
import { RealtimeRefresher } from "@/components/RealtimeRefresher";
import { getI18n } from "@/lib/i18n/server";
import { localePath } from "@/lib/i18n/config";

export const dynamic = 'force-dynamic';

export default async function AdminDashboard() {
  const user = await getSessionUser();

  if (!user) {
    return null;
  }

  const { locale, dict } = await getI18n();
  const t = dict.panelAdmin;

  // Obtener datos del perfil
  const [profile] = await db
    .select({ nombre: profiles.nombre })
    .from(profiles)
    .where(eq(profiles.id, user.id))
    .limit(1);

  const nombre = profile?.nombre || user.email;

  // Aviso del dashboard: peticiones de gestión en cola (sin asignar).
  const [cola] = await db
    .select({ n: count() })
    .from(reservas)
    .where(
      and(
        isNull(reservas.acompananteId),
        eq(reservas.tipoReserva, "gestion"),
        eq(reservas.estado, "pendiente")
      )
    );
  const candidaturas = await contarCandidaturasSinLeer();

  return (
    <div className="min-h-screen bg-(--bone)">
      <div className="max-w-4xl mx-auto px-4 py-12">
        <RealtimeRefresher />
        {/* Encabezado */}
        <div className="mb-8">
          <h1 className="font-display text-3xl font-semibold text-(--green) mb-2">
            {t.dashboard.h1}
          </h1>
          <p className="text-lg text-(--ink)/70">
            {t.dashboard.bienvenido.replace('{nombre}', String(nombre ?? ''))}
          </p>
        </div>

        {/* Tarjeta de información */}
        <div className="bg-(--bone-2) rounded-lg p-8 shadow-sm border border-(--line) mb-8">
          <h2 className="font-display text-xl font-medium text-(--green) mb-4">
            {t.dashboard.gestionTitulo}
          </h2>
          <p className="text-(--ink) mb-6">
            {t.dashboard.gestionDesc}
          </p>

          <div className="flex flex-col sm:flex-row gap-4">
            <Link
              href={localePath(locale, "/profile")}
              className="inline-flex items-center justify-center px-6 py-3 bg-(--terra) hover:opacity-80 text-(--bone) font-medium rounded-md transition-opacity duration-200"
            >
              {t.shared.verPerfil}
            </Link>

            <Link
              href={localePath(locale, "/admin/seguridad")}
              className="inline-flex items-center justify-center px-6 py-3 bg-(--bone-2) border border-(--line) hover:opacity-70 text-(--ink) font-medium rounded-md transition-opacity duration-200"
            >
              Verificación en dos pasos
            </Link>

            <form action={signOut}>
              <button
                type="submit"
                className="inline-flex items-center justify-center px-6 py-3 bg-(--bone-2) border border-(--line) hover:opacity-70 text-(--ink) font-medium rounded-md transition-opacity duration-200"
              >
                {t.shared.cerrarSesion}
              </button>
            </form>
          </div>
        </div>

        {/* Acciones rápidas */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-8">
          <Link
            href={localePath(locale, "/admin/acompanantes")}
            className="group rounded-xl border p-6 shadow-sm transition-opacity hover:opacity-80"
            style={{ background: 'var(--bone-2)', borderColor: 'var(--line)' }}
          >
            <div
              className="w-10 h-10 rounded-lg flex items-center justify-center mb-4"
              style={{ background: 'var(--green)' }}
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="white" strokeWidth={1.8}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
              </svg>
            </div>
            <h3 className="font-display text-lg font-medium text-(--green) mb-1">
              {t.dashboard.cardAcompanantesTitulo}
            </h3>
            <p className="text-sm text-(--ink)/60">
              {t.dashboard.cardAcompanantesDesc}
            </p>
            {candidaturas > 0 && (
              <p className="mt-3 text-sm font-medium" style={{ color: 'var(--terra)' }}>
                {candidaturas === 1 ? '1 candidatura sin leer' : `${candidaturas} candidaturas sin leer`}
              </p>
            )}
          </Link>

          <Link
            href={localePath(locale, "/admin/anunciantes")}
            className="group rounded-xl border p-6 shadow-sm transition-opacity hover:opacity-80"
            style={{ background: 'var(--bone-2)', borderColor: 'var(--line)' }}
          >
            <div
              className="w-10 h-10 rounded-lg flex items-center justify-center mb-4"
              style={{ background: 'var(--terra)' }}
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="white" strokeWidth={1.8}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
              </svg>
            </div>
            <h3 className="font-display text-lg font-medium text-(--green) mb-1">
              {t.dashboard.cardAnunciantesTitulo}
            </h3>
            <p className="text-sm text-(--ink)/60">{t.dashboard.cardAnunciantesDesc}</p>
          </Link>

          <Link
            href={localePath(locale, "/admin/resenas")}
            className="group rounded-xl border p-6 shadow-sm transition-opacity hover:opacity-80"
            style={{ background: 'var(--bone-2)', borderColor: 'var(--line)' }}
          >
            <div
              className="w-10 h-10 rounded-lg flex items-center justify-center mb-4"
              style={{ background: 'var(--terra)' }}
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="white" strokeWidth={1.8}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z" />
              </svg>
            </div>
            <h3 className="font-display text-lg font-medium text-(--green) mb-1">
              {t.dashboard.cardResenasTitulo}
            </h3>
            <p className="text-sm text-(--ink)/60">
              {t.dashboard.cardResenasDesc}
            </p>
          </Link>

          <Link
            href={localePath(locale, "/admin/equipo")}
            className="group rounded-xl border p-6 shadow-sm transition-opacity hover:opacity-80"
            style={{ background: 'var(--bone-2)', borderColor: 'var(--line)' }}
          >
            <div
              className="w-10 h-10 rounded-lg flex items-center justify-center mb-4"
              style={{ background: 'var(--green-deep)' }}
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="white" strokeWidth={1.8}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
              </svg>
            </div>
            <h3 className="font-display text-lg font-medium text-(--green) mb-1">
              {t.equipo.titulo}
            </h3>
            <p className="text-sm text-(--ink)/60">{t.equipo.subtitulo}</p>
          </Link>

          <Link
            href={localePath(locale, "/admin/formacion")}
            className="group rounded-xl border p-6 shadow-sm transition-opacity hover:opacity-80"
            style={{ background: 'var(--bone-2)', borderColor: 'var(--line)' }}
          >
            <div
              className="w-10 h-10 rounded-lg flex items-center justify-center mb-4"
              style={{ background: 'var(--green)' }}
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="white" strokeWidth={1.8}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 14l9-5-9-5-9 5 9 5zm0 0v6m-6.5-9.4V16c0 1.1 2.9 3 6.5 3s6.5-1.9 6.5-3v-5.4" />
              </svg>
            </div>
            <h3 className="font-display text-lg font-medium text-(--green) mb-1">Formación</h3>
            <p className="text-sm text-(--ink)/60">Curso de acompañantes: alumnos, formadores y contenido.</p>
          </Link>

          <Link
            href={localePath(locale, "/admin/tarifas")}
            className="group rounded-xl border p-6 shadow-sm transition-opacity hover:opacity-80"
            style={{ background: 'var(--bone-2)', borderColor: 'var(--line)' }}
          >
            <div
              className="w-10 h-10 rounded-lg flex items-center justify-center mb-4"
              style={{ background: 'var(--terra)' }}
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="white" strokeWidth={1.8}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <h3 className="font-display text-lg font-medium text-(--green) mb-1">
              {t.tarifas.titulo}
            </h3>
            <p className="text-sm text-(--ink)/60">{t.tarifas.tarifasDesc}</p>
          </Link>

          <Link
            href={localePath(locale, "/admin/reservas")}
            className="group rounded-xl border p-6 shadow-sm transition-opacity hover:opacity-80"
            style={{ background: 'var(--bone-2)', borderColor: 'var(--line)' }}
          >
            <div
              className="w-10 h-10 rounded-lg flex items-center justify-center mb-4"
              style={{ background: 'var(--green)' }}
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="white" strokeWidth={1.8}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
            </div>
            <h3 className="font-display text-lg font-medium text-(--green) mb-1 flex items-center gap-2 flex-wrap">
              {t.reservas.titulo}
              {(cola?.n ?? 0) > 0 && (
                <span
                  className="text-xs font-semibold px-2 py-0.5 rounded-full"
                  style={{ background: 'rgba(201,123,74,0.12)', color: 'var(--terra)' }}
                  title={t.dashboard.badgeReservasCola}
                  aria-label={`${cola?.n} ${t.dashboard.badgeReservasCola}`}
                >
                  {cola?.n}
                </span>
              )}
            </h3>
            <p className="text-sm text-(--ink)/60">{t.reservas.cardDesc}</p>
          </Link>

          <Link
            href={localePath(locale, "/admin/analiticas")}
            className="group rounded-xl border p-6 shadow-sm transition-opacity hover:opacity-80"
            style={{ background: 'var(--bone-2)', borderColor: 'var(--line)' }}
          >
            <div
              className="w-10 h-10 rounded-lg flex items-center justify-center mb-4"
              style={{ background: 'var(--green-deep)' }}
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="white" strokeWidth={1.8}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
              </svg>
            </div>
            <h3 className="font-display text-lg font-medium text-(--green) mb-1">
              {t.dashboard.cardAnaliticasTitulo}
            </h3>
            <p className="text-sm text-(--ink)/60">{t.dashboard.cardAnaliticasDesc}</p>
          </Link>
        </div>

        {/* Información de cuenta */}
        <div className="bg-(--bone-2) rounded-lg p-6 shadow-sm border border-(--line)">
          <h3 className="font-medium text-(--green) mb-2">{t.dashboard.cuentaTitulo}</h3>
          <div className="text-sm text-(--ink)/70 space-y-1">
            <p>{t.shared.email}: {user.email}</p>
            <p>{t.shared.rol}: {t.shared.superadmin}</p>
            {profile?.nombre && <p>{t.shared.nombre}: {profile.nombre}</p>}
          </div>
        </div>
      </div>
    </div>
  );
}
