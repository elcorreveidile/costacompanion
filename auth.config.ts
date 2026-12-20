import type { NextAuthConfig } from "next-auth";

/**
 * Configuración base de Auth.js — SEGURA PARA EDGE.
 *
 * No importa el adaptador, la BD (pg) ni providers Node (nodemailer/bcrypt),
 * porque este objeto lo usa el middleware, que corre en el runtime edge.
 * El adaptador y los providers se añaden en auth.ts (runtime Node).
 */

const PROTECTED_PREFIXES = [
  "/cliente",
  "/acompanante",
  "/anunciante",
  "/admin",
  "/profile",
] as const;

const ROLE_ROUTES: Record<string, string> = {
  cliente: "/cliente",
  acompanante: "/acompanante",
  anunciante: "/anunciante",
  superadmin: "/admin",
};

/**
 * Un superadmin sin segundo factor verificado recibe este rol "de espera":
 * no casa con ninguna comprobación `rol === "superadmin"`, así que no puede
 * hacer nada de admin hasta pasar por /auth/2fa.
 */
export const ROL_SUPERADMIN_PENDIENTE_2FA = "superadmin_2fa";
/** Cada cuánto se vuelve a pedir el segundo factor al superadmin. */
export const VIGENCIA_2FA_MS = 7 * 24 * 60 * 60_000;

export function rolEfectivo(rol: string | undefined, mfaAt: unknown): string | undefined {
  if (rol !== "superadmin") return rol;
  const vigente =
    typeof mfaAt === "number" && mfaAt <= Date.now() && Date.now() - mfaAt < VIGENCIA_2FA_MS;
  return vigente ? rol : ROL_SUPERADMIN_PENDIENTE_2FA;
}

export default {
  // Confía en el host de la petición (necesario en previews *.vercel.app y en
  // dominios propios) para construir bien la URL de callback del enlace mágico.
  trustHost: true,
  pages: { signIn: "/auth/login" },
  providers: [], // se rellenan en auth.ts (Node)
  callbacks: {
    // Protección de rutas por rol. OJO: Auth.js lo ejecuta ANTES del handler
    // de middleware.ts (ambos aplican), así que debe ser coherente con él.
    authorized({ auth, request }) {
      const { pathname } = request.nextUrl;
      const isProtected = PROTECTED_PREFIXES.some((p) => pathname.startsWith(p));
      if (!isProtected) return true;

      const user = auth?.user;
      if (!user) return false; // no autenticado → redirige a /auth/login

      const rol = user.rol;
      // El handler de middleware.ts lo manda a /auth/2fa.
      if (rol === ROL_SUPERADMIN_PENDIENTE_2FA) return true;
      for (const [r, route] of Object.entries(ROLE_ROUTES)) {
        if (pathname.startsWith(route) && rol !== r) {
          return Response.redirect(new URL("/unauthorized", request.nextUrl));
        }
      }
      return true;
    },
    // Vuelca rol e id en el token en el momento del login (sin tocar la BD:
    // el objeto `user` del adaptador ya trae la fila de profiles).
    jwt({ token, user }) {
      if (user) {
        token.rol = user.rol;
        token.uid = user.id;
      }
      return token;
    },
    session({ session, token }) {
      if (session.user) {
        session.user.id = (token.uid as string) ?? (token.sub as string);
        session.user.rol = rolEfectivo(token.rol as string | undefined, token.mfaAt);
      }
      return session;
    },
  },
} satisfies NextAuthConfig;
