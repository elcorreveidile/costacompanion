import { and, eq, like, ne } from "drizzle-orm";
import { db } from "./index";
import { profiles, rateLimits } from "./schema";

/**
 * Cambia el email de un perfil (p. ej. el del superadmin).
 * Si el perfil tiene un alta de 2FA a medias, la anula (el código se envió a
 * la dirección vieja) y libera el límite de envíos para pedir otro ya.
 * No toca nada si el email nuevo ya pertenece a otro perfil: lo informa.
 *
 *   npm run admin:cambiar-email -- <email actual> <email nuevo>
 */
async function main() {
  const actual = (process.argv[2] ?? "").trim().toLowerCase();
  const nuevo = (process.argv[3] ?? "").trim().toLowerCase();
  if (!actual || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nuevo)) {
    console.error("Uso: npm run admin:cambiar-email -- <email actual> <email nuevo>");
    process.exit(1);
  }

  const [perfil] = await db
    .select({ id: profiles.id, rol: profiles.rol })
    .from(profiles)
    .where(eq(profiles.email, actual))
    .limit(1);
  if (!perfil) {
    console.error(`No hay ningún perfil con el email ${actual}.`);
    process.exit(1);
  }

  const [ocupado] = await db
    .select({ id: profiles.id, rol: profiles.rol, creado: profiles.createdAt })
    .from(profiles)
    .where(and(eq(profiles.email, nuevo), ne(profiles.id, perfil.id)))
    .limit(1);
  if (ocupado) {
    console.error(
      `El email ${nuevo} ya pertenece a otro perfil (id ${ocupado.id}, rol ${ocupado.rol}, creado ${ocupado.creado.toISOString()}). No se ha cambiado nada.`
    );
    process.exit(2);
  }

  await db
    .update(profiles)
    .set({ email: nuevo, emailVerified: new Date(), totpPendiente: null })
    .where(eq(profiles.id, perfil.id));
  await db.delete(rateLimits).where(like(rateLimits.key, `2fa%:${perfil.id}`));

  console.log(`Email cambiado: ${actual} → ${nuevo} (rol ${perfil.rol}). Alta de 2FA pendiente anulada.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
