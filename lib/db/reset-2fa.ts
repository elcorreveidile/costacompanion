import { eq, or } from "drizzle-orm";
import { db } from "./index";
import { profiles } from "./schema";

/**
 * Desactiva el segundo factor de un perfil (último recurso si se pierden el
 * móvil Y los códigos de recuperación). En el siguiente acceso se pedirá
 * darlo de alta de nuevo (con código por email).
 *
 *   npm run admin:reset-2fa -- <número de usuario o email>
 */
async function main() {
  const id = (process.argv[2] ?? "").trim();
  if (!id) {
    console.error("Uso: npm run admin:reset-2fa -- <número de usuario o email>");
    process.exit(1);
  }
  const filas = await db
    .update(profiles)
    .set({
      totpSecreto: null,
      totpUltimoPaso: null,
      totpRecuperacion: null,
      totpPendiente: null,
    })
    .where(or(eq(profiles.numeroUsuario, id), eq(profiles.email, id.toLowerCase())))
    .returning({ id: profiles.id, rol: profiles.rol });
  if (filas.length === 0) {
    console.error("No hay ningún perfil con ese número de usuario o email.");
    process.exit(1);
  }
  console.log(`Segundo factor desactivado (${filas.length} perfil, rol ${filas[0].rol}).`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
