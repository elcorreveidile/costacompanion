import NextAuth from "next-auth";
import { DrizzleAdapter } from "@auth/drizzle-adapter";
import Nodemailer from "next-auth/providers/nodemailer";
import Google from "next-auth/providers/google";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { and, eq, lt, or, isNull, lte, sql } from "drizzle-orm";
import authConfig from "@/auth.config";
import { db } from "@/lib/db";
import {
  profiles,
  accounts,
  sessions,
  verificationTokens,
} from "@/lib/db/schema";
import { MAIL_FROM } from "@/lib/mailer";
import { emailMagicLink } from "@/lib/email";
import { permitir, permitirPorIp } from "@/lib/seguridad/rateLimit";
import { verificarSegundoFactor } from "@/lib/seguridad/dosFactores";

/**
 * Motor de Auth.js completo (runtime Node): adaptador Drizzle + providers.
 * El middleware NO importa este archivo (usa auth.config.ts, edge-safe).
 */

const MAX_INTENTOS = 5;
const BLOQUEO_MIN = 15;
/** Cada cuánto se revalida el rol del token contra la BD (rol cambiado / cuenta borrada). */
const REVALIDAR_ROL_MS = 5 * 60_000;

export const { handlers, auth, signIn, signOut, unstable_update } = NextAuth({
  ...authConfig,
  adapter: DrizzleAdapter(db, {
    usersTable: profiles,
    accountsTable: accounts,
    sessionsTable: sessions,
    verificationTokensTable: verificationTokens,
  }),
  session: { strategy: "jwt" },
  callbacks: {
    ...authConfig.callbacks,
    // Versión Node del jwt: si el login por magic link no trajo el rol en el
    // objeto `user`, lo busca en la BD (aquí sí se puede; corre en el handler,
    // no en el edge). El middleware sigue usando la versión de auth.config.ts.
    async jwt({ token, user, trigger, session }) {
      // Segundo factor del superadmin: llega por update() (servidor o cliente).
      // NUNCA se confía en un flag: se verifica aquí el código contra la BD.
      if (trigger === "update") {
        const codigo = (session as { codigo2fa?: unknown } | undefined)?.codigo2fa;
        const uid = (token.uid as string | undefined) ?? token.sub;
        if (typeof codigo === "string" && uid && token.rol === "superadmin") {
          if (await verificarSegundoFactor(uid, codigo)) token.mfaAt = Date.now();
        }
        return token;
      }
      if (user) {
        token.uid = user.id;
        token.rol = user.rol;
        if (!token.rol && user.id) {
          const rows = await db
            .select({ rol: profiles.rol })
            .from(profiles)
            .where(eq(profiles.id, user.id))
            .limit(1);
          token.rol = rows[0]?.rol;
        }
        token.rolAt = Date.now();
        // Login nuevo ⇒ el segundo factor se vuelve a pedir.
        delete token.mfaAt;
        return token;
      }
      // Revalidación periódica: un cambio de rol (o el borrado del perfil) se
      // aplica en minutos, no al caducar el JWT (30 días).
      const uid = (token.uid as string | undefined) ?? token.sub;
      const rolAt = typeof token.rolAt === "number" ? token.rolAt : 0;
      if (uid && Date.now() - rolAt > REVALIDAR_ROL_MS) {
        const [p] = await db
          .select({ rol: profiles.rol })
          .from(profiles)
          .where(eq(profiles.id, uid))
          .limit(1);
        if (!p) return null; // perfil borrado ⇒ sesión inválida
        token.rol = p.rol;
        token.rolAt = Date.now();
      }
      return token;
    },
  },
  providers: [
    // Google OAuth. allowDangerousEmailAccountLinking es seguro aquí: el magic
    // link y Google verifican ambos la propiedad del email (jamás añadir un
    // proveedor sin email verificado). Así, quien entró antes por magic link
    // puede vincular su cuenta de Google conservando rol e idioma.
    Google({
      clientId: process.env.AUTH_GOOGLE_ID,
      clientSecret: process.env.AUTH_GOOGLE_SECRET,
      allowDangerousEmailAccountLinking: true,
    }),
    // Enlace mágico por email, vía SMTP de Brevo.
    Nodemailer({
      server: {
        host: process.env.BREVO_SMTP_HOST ?? "smtp-relay.brevo.com",
        port: Number(process.env.BREVO_SMTP_PORT ?? "587"),
        auth: {
          user: process.env.BREVO_SMTP_USER,
          pass: process.env.BREVO_SMTP_KEY,
        },
      },
      from: MAIL_FROM,
      // Correo con la marca Costa Companion (sustituye a la plantilla genérica).
      async sendVerificationRequest({ identifier, url }) {
        // Límite anti-bombardeo de correos: cubre también la llamada directa a
        // /api/auth/signin/nodemailer, que no pasa por la server action.
        const email = identifier.trim().toLowerCase();
        const ok =
          (await permitir(`magic:email:${email}`, 5, 15 * 60)) &&
          (await permitirPorIp("magic", 20, 60 * 60));
        if (!ok) throw new Error("rate_limited");
        // Idioma del destinatario si ya tiene perfil; si no, español por defecto.
        // Best-effort: el fallo del lookup no debe impedir el envío del enlace.
        let idioma: string | undefined;
        try {
          const [p] = await db
            .select({ idioma: profiles.idiomaPreferido })
            .from(profiles)
            .where(eq(profiles.email, identifier))
            .limit(1);
          idioma = p?.idioma ?? undefined;
        } catch (e) {
          console.error("magic link idioma lookup:", e);
        }
        // emailMagicLink NO captura el error: si el envío falla, Auth.js se entera.
        await emailMagicLink({ to: identifier, url, idioma });
      },
    }),
    // Número de usuario + PIN (solo acompañantes y admin), con bloqueo.
    Credentials({
      id: "pin",
      name: "PIN",
      credentials: {
        numeroUsuario: { label: "Número de usuario", type: "text" },
        pin: { label: "PIN", type: "password" },
      },
      async authorize(credentials) {
        const numeroUsuario = String(credentials?.numeroUsuario ?? "").trim();
        const pin = String(credentials?.pin ?? "");
        if (!numeroUsuario || !pin) return null;

        // Límite por IP (cubre también la llamada directa al callback de Auth.js):
        // frena el barrido de números de usuario con un mismo PIN.
        if (!(await permitirPorIp("pin", 20, 15 * 60))) return null;

        const rows = await db
          .select()
          .from(profiles)
          .where(eq(profiles.numeroUsuario, numeroUsuario))
          .limit(1);
        const user = rows[0];
        if (!user || !user.pinHash) return null;

        // Solo acompañantes y admin pueden entrar por PIN.
        if (user.rol !== "acompanante" && user.rol !== "superadmin") return null;

        const ahora = new Date();

        // Bloqueo vencido ⇒ contador a cero (condicional: solo si sigue vencido).
        if (user.pinBloqueadoHasta && user.pinBloqueadoHasta <= ahora) {
          await db
            .update(profiles)
            .set({ pinIntentos: 0, pinBloqueadoHasta: null })
            .where(
              and(
                eq(profiles.id, user.id),
                lte(profiles.pinBloqueadoHasta, ahora)
              )
            );
        }

        // Reserva ATÓMICA de un intento ANTES de comparar: aunque lleguen
        // muchas peticiones en paralelo, solo MAX_INTENTOS llegan a bcrypt
        // por cada ventana de bloqueo.
        const [reservado] = await db
          .update(profiles)
          .set({ pinIntentos: sql`${profiles.pinIntentos} + 1` })
          .where(
            and(
              eq(profiles.id, user.id),
              lt(profiles.pinIntentos, MAX_INTENTOS),
              or(
                isNull(profiles.pinBloqueadoHasta),
                lte(profiles.pinBloqueadoHasta, ahora)
              )
            )
          )
          .returning({ intentos: profiles.pinIntentos });
        if (!reservado) {
          // Sin intentos disponibles: asegura el bloqueo si aún no lo tenía.
          await db
            .update(profiles)
            .set({ pinBloqueadoHasta: new Date(Date.now() + BLOQUEO_MIN * 60_000) })
            .where(and(eq(profiles.id, user.id), isNull(profiles.pinBloqueadoHasta)));
          return null;
        }

        const ok = await bcrypt.compare(pin, user.pinHash);
        if (!ok) {
          if (reservado.intentos >= MAX_INTENTOS) {
            await db
              .update(profiles)
              .set({ pinBloqueadoHasta: new Date(Date.now() + BLOQUEO_MIN * 60_000) })
              .where(eq(profiles.id, user.id));
          }
          return null;
        }

        // Éxito: reinicia el contador de intentos.
        await db
          .update(profiles)
          .set({ pinIntentos: 0, pinBloqueadoHasta: null })
          .where(eq(profiles.id, user.id));

        return {
          id: user.id,
          name: user.name ?? user.nombre ?? null,
          email: user.email,
          rol: user.rol,
        };
      },
    }),
  ],
});
