import { sql } from "drizzle-orm";
import {
  pgTable,
  pgEnum,
  uuid,
  text,
  boolean,
  integer,
  bigint,
  numeric,
  timestamp,
  jsonb,
  index,
  uniqueIndex,
  check,
  primaryKey,
} from "drizzle-orm/pg-core";

/**
 * Esquema Drizzle — Costa Companion (Neon Postgres).
 *
 * Traducción fiel de supabase/migrations/001–007, con dos cambios de diseño
 * al salir de Supabase:
 *   1. Sin RLS: la autorización pasa a la capa de aplicación (helpers de sesión
 *      + comprobaciones de rol en server actions y middleware).
 *   2. `profiles` deja de referenciar `auth.users`. Es la tabla de usuarios de
 *      Auth.js: se le añaden email, pin_hash y numero_usuario (login por PIN),
 *      además del rol y los datos de perfil.
 *
 * Las tablas de adaptador de Auth.js (accounts, sessions, verification_tokens)
 * y los triggers de agregación de reseñas se añaden en sus fases respectivas.
 */

// ── ENUMs ────────────────────────────────────────────────────────────────────

export const rolUsuario = pgEnum("rol_usuario", [
  "cliente",
  "acompanante",
  "anunciante",
  "superadmin",
]);
export const modalidadServicio = pgEnum("modalidad_servicio", [
  "presencial",
  "remoto",
  "ambos",
]);
export const estadoReserva = pgEnum("estado_reserva", [
  "pendiente",
  "confirmada",
  "rechazada",
  "cancelada",
  "completada",
]);
export const estadoSolicitud = pgEnum("estado_solicitud", [
  "pendiente",
  "aceptada",
  "rechazada",
]);
export const estadoDisponibilidad = pgEnum("estado_disponibilidad", [
  "abierto",
  "cerrado",
]);
export const unidadPrecio = pgEnum("unidad_precio", ["hora", "servicio", "sesion"]);
export const grupoCategoria = pgEnum("grupo_categoria", [
  "tramites",
  "salud",
  "propiedad",
  "otros",
]);
export const categoriaAnunciante = pgEnum("categoria_anunciante", [
  "inmobiliaria",
  "salud",
  "legal",
  "restauracion",
  "comercio",
  "otros",
]);
export const planAnunciante = pgEnum("plan_anunciante", ["basico", "destacado"]);
export const estadoStripe = pgEnum("estado_stripe", [
  "sin_suscripcion",
  "active",
  "past_due",
  "canceled",
  "trialing",
]);
/** Modo de la sesión de gestión (define el precio, junto con zona y urgencia). */
export const modoGestion = pgEnum("modo_gestion", [
  "remota",
  "horas",
  "media_jornada",
  "jornada",
]);
/** Tipo de reserva. NULL = reservas de clases/legacy (flujo antiguo sin pago). */
export const tipoReserva = pgEnum("tipo_reserva", ["gestion", "clase"]);
/** Estado del cobro de una gestión. */
export const estadoPago = pgEnum("estado_pago", [
  "no_aplica",
  "pendiente_pago",
  "pagada",
  "pendiente_cobro",
  "cobrada",
  "reembolsada",
]);
/** Método de pago elegido. Remota ⇒ siempre tarjeta. */
export const metodoPago = pgEnum("metodo_pago", ["tarjeta", "efectivo"]);
/** Política de cancelación aplicada al cancelar (según plazo restante). */
export const politicaCancelacion = pgEnum("politica_cancelacion", [
  "gratuita",
  "mitad",
  "sin_reembolso",
  "no_show",
]);

// ── profiles — un registro por usuario (tabla de usuarios de Auth.js) ─────────

export const profiles = pgTable(
  "profiles",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    rol: rolUsuario("rol").notNull().default("cliente"),
    nombre: text("nombre"),
    telefono: text("telefono"),
    idiomaPreferido: text("idioma_preferido"),
    // Campos de autenticación (antes vivían en auth.users de Supabase)
    name: text("name"),
    email: text("email").unique(),
    emailVerified: timestamp("email_verified", { withTimezone: true }),
    image: text("image"),
    // Login por PIN (solo acompañantes y admin)
    pinHash: text("pin_hash"),
    numeroUsuario: text("numero_usuario").unique(),
    pinIntentos: integer("pin_intentos").notNull().default(0),
    pinBloqueadoHasta: timestamp("pin_bloqueado_hasta", { withTimezone: true }),
    // Segundo factor (TOTP), obligatorio para superadmin. Secretos cifrados
    // con AES-GCM (clave derivada de AUTH_SECRET); recuperación como hashes.
    totpSecreto: text("totp_secreto"),
    totpUltimoPaso: bigint("totp_ultimo_paso", { mode: "number" }),
    totpRecuperacion: text("totp_recuperacion").array(),
    totpPendiente: text("totp_pendiente"),
    // Puede formar a otros acompañantes (curso de formación).
    esFormador: boolean("es_formador").notNull().default(false),
    // Antecedente de no-shows con pago en efectivo (≥2) ⇒ prepago obligatorio.
    efectivoBloqueado: boolean("efectivo_bloqueado").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    check(
      "idioma_preferido_valido",
      sql`${t.idiomaPreferido} IS NULL OR ${t.idiomaPreferido} IN ('es','en','fr','de','nl','ru','uk')`
    ),
  ]
);

// ── service_categories — catálogo extensible de categorías ────────────────────

export const serviceCategories = pgTable("service_categories", {
  id: uuid("id").primaryKey().defaultRandom(),
  key: text("key").notNull().unique(),
  grupo: grupoCategoria("grupo").notNull(),
  nombre: jsonb("nombre").notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

// ── acompanantes — proveedor del servicio ─────────────────────────────────────

export const acompanantes = pgTable(
  "acompanantes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    profileId: uuid("profile_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    slug: text("slug").notNull().unique(),
    nombrePublico: text("nombre_publico").notNull(),
    fotoUrl: text("foto_url"),
    bio: jsonb("bio").default({}),
    idiomas: text("idiomas")
      .array()
      .notNull()
      .default(sql`'{}'`),
    zonas: text("zonas")
      .array()
      .notNull()
      .default(sql`'{}'`),
    // Municipio base del acompañante (key de la tabla `zonas`): las gestiones
    // en esta zona no llevan recargo. Null ⇒ recargo en todas las zonas.
    zonaBase: text("zona_base"),
    modalidades: modalidadServicio("modalidades")
      .array()
      .notNull()
      .default(sql`'{}'`),
    emailContacto: text("email_contacto"),
    whatsapp: text("whatsapp"),
    titulacion: text("titulacion"),
    interpreteJurado: boolean("interprete_jurado").notNull().default(false),
    aniosExperiencia: integer("anios_experiencia"),
    imparteClases: boolean("imparte_clases").notNull().default(false),
    // Acepta reservas de gestiones con la tarjeta de precios de la plataforma.
    aceptaGestiones: boolean("acepta_gestiones").notNull().default(true),
    valoracionMedia: numeric("valoracion_media", { precision: 3, scale: 2 }),
    numResenas: integer("num_resenas").notNull().default(0),
    activo: boolean("activo").notNull().default(false),
    destacado: boolean("destacado").notNull().default(false),
    stripeCustomerId: text("stripe_customer_id"),
    stripeSubscriptionId: text("stripe_subscription_id"),
    stripeSubscriptionStatus: estadoStripe("stripe_subscription_status")
      .notNull()
      .default("sin_suscripcion"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("acompanantes_activo_destacado_idx").on(t.activo, t.destacado),
    index("acompanantes_profile_id_idx").on(t.profileId),
    check("slug_format", sql`${t.slug} ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'`),
  ]
);

// ── servicios — oferta concreta de un acompañante ─────────────────────────────

export const servicios = pgTable(
  "servicios",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    acompananteId: uuid("acompanante_id")
      .notNull()
      .references(() => acompanantes.id, { onDelete: "cascade" }),
    categoria: uuid("categoria")
      .notNull()
      .references(() => serviceCategories.id),
    titulo: jsonb("titulo").notNull().default({}),
    descripcion: jsonb("descripcion").default({}),
    modalidad: modalidadServicio("modalidad").notNull(),
    precio: numeric("precio", { precision: 10, scale: 2 }).notNull(),
    unidadPrecio: unidadPrecio("unidad_precio").notNull().default("hora"),
    esClase: boolean("es_clase").notNull().default(false),
    activo: boolean("activo").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("servicios_acompanante_id_idx").on(t.acompananteId),
    index("servicios_categoria_idx").on(t.categoria),
    check("precio_no_negativo", sql`${t.precio} >= 0`),
  ]
);

// ── paquetes_clases — bonos de clases (servicios con es_clase=true) ────────────

export const paquetesClases = pgTable(
  "paquetes_clases",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    servicioId: uuid("servicio_id")
      .notNull()
      .references(() => servicios.id, { onDelete: "cascade" }),
    numSesiones: integer("num_sesiones").notNull(),
    precioTotal: numeric("precio_total", { precision: 10, scale: 2 }).notNull(),
    activo: boolean("activo").notNull().default(true),
  },
  (t) => [
    check("num_sesiones_positivo", sql`${t.numSesiones} > 0`),
    check("precio_total_no_negativo", sql`${t.precioTotal} >= 0`),
  ]
);

// ── disponibilidad — franjas horarias abiertas por el acompañante ─────────────

export const disponibilidad = pgTable(
  "disponibilidad",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    acompananteId: uuid("acompanante_id")
      .notNull()
      .references(() => acompanantes.id, { onDelete: "cascade" }),
    fechaHora: timestamp("fecha_hora", { withTimezone: true }).notNull(),
    duracionMin: integer("duracion_min").notNull(),
    modalidad: modalidadServicio("modalidad").notNull(),
    zona: text("zona"),
    estado: estadoDisponibilidad("estado").notNull().default("abierto"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("disponibilidad_acompanante_fecha_idx").on(t.acompananteId, t.fechaHora),
    check("duracion_positiva", sql`${t.duracionMin} > 0`),
  ]
);

// ── reservas — cita concreta cliente ↔ acompañante ────────────────────────────

export const reservas = pgTable(
  "reservas",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // NULL = petición en cola de asignación (Fase C1); se fija al asignar
    acompananteId: uuid("acompanante_id").references(() => acompanantes.id, {
      onDelete: "restrict",
    }),
    clienteId: uuid("cliente_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "restrict" }),
    servicioId: uuid("servicio_id").references(() => servicios.id, {
      onDelete: "set null",
    }),
    disponibilidadId: uuid("disponibilidad_id").references(
      () => disponibilidad.id,
      { onDelete: "set null" }
    ),
    fechaHora: timestamp("fecha_hora", { withTimezone: true }).notNull(),
    modalidad: modalidadServicio("modalidad").notNull(),
    zona: text("zona"),
    // dato sensible — RGPD art. 9; nunca en emails ni logs
    detalleServicio: text("detalle_servicio"),
    estado: estadoReserva("estado").notNull().default("pendiente"),
    // ── Reservas de gestiones (v2) ──
    // tipoReserva NULL ⇒ reserva de clases/legacy (sin pago, precio decimal).
    tipoReserva: tipoReserva("tipo_reserva"),
    modoGestion: modoGestion("modo_gestion"),
    // horas pedidas en modo 'horas' (se fijan al crear; el precio final se
    // recalcula al asignar — Fase C1)
    horas: integer("horas"),
    // metadata del catálogo de gestiones (tipos_gestion.key)
    tipoGestionKey: text("tipo_gestion_key"),
    // idioma en el que se acompaña (code ISO de profiles.idiomaPreferido)
    idiomaGestion: text("idioma_gestion"),
    metodoPago: metodoPago("metodo_pago"),
    estadoPago: estadoPago("estado_pago").notNull().default("no_aplica"),
    // importe total en CÉNTIMOS (gestiones); snapshot inmutable del cálculo
    precioTotalCents: integer("precio_total_cents"),
    precioDesglose: jsonb("precio_desglose"),
    moneda: text("moneda").notNull().default("eur"),
    stripeCheckoutSessionId: text("stripe_checkout_session_id"),
    stripePaymentIntentId: text("stripe_payment_intent_id"),
    stripeRefundId: text("stripe_refund_id"),
    reembolsoCents: integer("reembolso_cents").notNull().default(0),
    politicaAplicada: politicaCancelacion("politica_aplicada"),
    canceladaPor: text("cancelada_por"), // 'cliente'|'acompanante'|'superadmin'|'sistema'
    canceladaMotivo: text("cancelada_motivo"),
    noShow: boolean("no_show").notNull().default(false),
    noShowAt: timestamp("no_show_at", { withTimezone: true }),
    // notas post-gestión — privado (acompañante asignado + superadmin); RGPD:
    // sin diagnósticos ni datos de terceros
    notasAcompanante: text("notas_acompanante"),
    // videollamada (modo remota): enlace Jitsi autogenerado o Meet/Zoom manual
    enlaceVideo: text("enlace_video"),
    enlaceVideoOrigen: text("enlace_video_origen"), // 'auto_jitsi' | 'manual'
    // dedupe de notificaciones (push/email)
    pushConfirmacionEnviadaAt: timestamp("push_confirmacion_enviada_at", {
      withTimezone: true,
    }),
    pushRecordatorio24hEnviadoAt: timestamp(
      "push_recordatorio_24h_enviado_at",
      { withTimezone: true }
    ),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    // momento de la asignación manual (Fase C1)
    asignadoAt: timestamp("asignado_at", { withTimezone: true }),
    canceladaAt: timestamp("cancelada_at", { withTimezone: true }),
  },
  (t) => [
    index("reservas_acompanante_estado_idx").on(t.acompananteId, t.estado),
    index("reservas_cliente_idx").on(t.clienteId),
    index("reservas_cliente_fecha_idx").on(t.clienteId, t.fechaHora),
    index("reservas_acompanante_fecha_idx").on(t.acompananteId, t.fechaHora),
    index("reservas_recordatorio_idx").on(t.estado, t.fechaHora),
    // cola de asignación C1: peticiones de gestión sin acompañante
    index("reservas_cola_asignacion_idx")
      .on(t.createdAt)
      .where(
        sql`${t.acompananteId} IS NULL AND ${t.tipoReserva} = 'gestion' AND ${t.estado} = 'pendiente'`
      ),
  ]
);

// ── solicitudes — solicitud a medida del cliente ──────────────────────────────

export const solicitudes = pgTable(
  "solicitudes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    acompananteId: uuid("acompanante_id")
      .notNull()
      .references(() => acompanantes.id, { onDelete: "restrict" }),
    clienteId: uuid("cliente_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "restrict" }),
    descripcion: text("descripcion").notNull(),
    // dato sensible — RGPD art. 9; nunca en emails ni logs
    detalleServicio: text("detalle_servicio"),
    fechaHoraDeseada: timestamp("fecha_hora_deseada", { withTimezone: true }),
    modalidad: modalidadServicio("modalidad").notNull(),
    zona: text("zona"),
    precioPropuesto: numeric("precio_propuesto", { precision: 10, scale: 2 }),
    estado: estadoSolicitud("estado").notNull().default("pendiente"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("solicitudes_acompanante_estado_idx").on(t.acompananteId, t.estado),
    check(
      "precio_propuesto_no_negativo",
      sql`${t.precioPropuesto} IS NULL OR ${t.precioPropuesto} >= 0`
    ),
  ]
);

// ── resenas — valoración del cliente tras el servicio ─────────────────────────

export const resenas = pgTable(
  "resenas",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    acompananteId: uuid("acompanante_id")
      .notNull()
      .references(() => acompanantes.id, { onDelete: "cascade" }),
    clienteId: uuid("cliente_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "restrict" }),
    reservaId: uuid("reserva_id").references(() => reservas.id, {
      onDelete: "set null",
    }),
    puntuacion: integer("puntuacion").notNull(),
    comentario: text("comentario"),
    aprobada: boolean("aprobada").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("resenas_acompanante_aprobada_idx").on(t.acompananteId, t.aprobada),
    // Una reseña por reserva (evita duplicados por doble envío concurrente).
    uniqueIndex("resenas_reserva_key").on(t.reservaId),
    check("puntuacion_rango", sql`${t.puntuacion} BETWEEN 1 AND 5`),
  ]
);

// ── mensajes — chat interno ───────────────────────────────────────────────────

export const mensajes = pgTable(
  "mensajes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    reservaId: uuid("reserva_id").references(() => reservas.id, {
      onDelete: "set null",
    }),
    solicitudId: uuid("solicitud_id").references(() => solicitudes.id, {
      onDelete: "set null",
    }),
    emisorId: uuid("emisor_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "restrict" }),
    receptorId: uuid("receptor_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "restrict" }),
    texto: text("texto").notNull(),
    leido: boolean("leido").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("mensajes_reserva_idx").on(t.reservaId),
    index("mensajes_emisor_receptor_idx").on(t.emisorId, t.receptorId),
  ]
);

// ── anunciantes — Local Partners ──────────────────────────────────────────────

export const anunciantes = pgTable(
  "anunciantes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    profileId: uuid("profile_id").references(() => profiles.id, {
      onDelete: "set null",
    }),
    nombreNegocio: text("nombre_negocio").notNull(),
    slug: text("slug").notNull().unique(),
    categoria: categoriaAnunciante("categoria").notNull(),
    descripcion: jsonb("descripcion").default({}),
    logoUrl: text("logo_url"),
    web: text("web"),
    telefono: text("telefono"),
    email: text("email"),
    whatsapp: text("whatsapp"),
    zona: text("zona"),
    direccion: text("direccion"),
    plan: planAnunciante("plan").notNull().default("basico"),
    activo: boolean("activo").notNull().default(false),
    stripeCustomerId: text("stripe_customer_id"),
    stripeSubscriptionId: text("stripe_subscription_id"),
    stripeSubscriptionStatus: estadoStripe("stripe_subscription_status")
      .notNull()
      .default("sin_suscripcion"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("anunciantes_activo_plan_idx").on(t.activo, t.plan),
    check("slug_anunciante_format", sql`${t.slug} ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'`),
  ]
);

// ── solicitudes_acompanante — leads de candidatos a acompañante ───────────────

export const solicitudesAcompanante = pgTable("solicitudes_acompanante", {
  id: uuid("id").primaryKey().defaultRandom(),
  nombre: text("nombre").notNull(),
  email: text("email").notNull(),
  telefono: text("telefono"),
  idiomas: text("idiomas")
    .array()
    .notNull()
    .default(sql`'{}'`),
  zona: text("zona"),
  mensaje: text("mensaje"),
  leida: boolean("leida").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

// ── zonas — municipios con precio de la Costa del Sol ────────────────────────
// Fuente canónica para el recargo por zona de la tarjeta de precios.
// Los nombres de display i18n siguen en los diccionarios (zonasNombres); este
// jsonb es la copia editable desde el panel admin. "Toda la Costa del Sol" NO
// es una zona de reserva: es un marcador de cobertura del acompañante.

export const zonas = pgTable("zonas", {
  key: text("key").primaryKey(),
  nombre: jsonb("nombre").notNull().default({}),
  recargoCents: integer("recargo_cents").notNull().default(0),
  orden: integer("orden").notNull().default(0),
  activo: boolean("activo").notNull().default(true),
});

// ── tarifas — tarjeta de precios de la plataforma, por modo de sesión ─────────
// El tipo de gestión es metadata; el precio depende solo del modo.
// Importes en CÉNTIMOS (enteros). Editable por superadmin (validar contra
// mercado antes de publicar).

export const tarifas = pgTable(
  "tarifas",
  {
    key: text("key").primaryKey(), // 'remota' | 'hora' | 'media_jornada' | 'jornada'
    descripcion: jsonb("descripcion").notNull().default({}),
    importeCents: integer("importe_cents").notNull(),
    unidad: text("unidad").notNull(), // 'sesion' | 'hora'
    orden: integer("orden").notNull().default(0),
    activo: boolean("activo").notNull().default(true),
  },
  (t) => [check("tarifa_importe_positivo", sql`${t.importeCents} > 0`)]
);

// ── config_precios — parámetros numéricos del cálculo de precios ──────────────
// Urgencia, mínimos facturables, plazos de cancelación, recordatorio, retención.

export const configPrecios = pgTable("config_precios", {
  clave: text("clave").primaryKey(),
  valorEntero: integer("valor_entero").notNull(),
  descripcion: text("descripcion"),
});

// ── tipos_gestion — catálogo de tipos de gestión (metadata de la reserva) ─────

export const tiposGestion = pgTable("tipos_gestion", {
  key: text("key").primaryKey(), // 'medica', 'administrativa', 'notarial', ...
  nombre: jsonb("nombre").notNull().default({}),
  orden: integer("orden").notNull().default(0),
  activo: boolean("activo").notNull().default(true),
});

// ── documentos — docs de citación de una reserva (Vercel Blob privado) ────────
// Sensibles por diseño (RGPD art. 9): cita médica, carta de la administración…
// Acceso SOLO vía /api/documentos/[id] con sesión + ownership ⇒ URL firmada 5 min.

export const documentos = pgTable(
  "documentos",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    reservaId: uuid("reserva_id")
      .notNull()
      .references(() => reservas.id, { onDelete: "cascade" }),
    // Desnormalizados para autorizar sin joins: dueño y acompañante asignado.
    clienteId: uuid("cliente_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    acompananteId: uuid("acompanante_id")
      .notNull()
      .references(() => acompanantes.id, { onDelete: "cascade" }),
    blobPathname: text("blob_pathname").notNull(),
    blobUrl: text("blob_url").notNull(),
    mime: text("mime").notNull(),
    bytes: integer("bytes").notNull(),
    nombreOriginal: text("nombre_original").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    // soft-delete: corta el acceso de inmediato; el cron de purga remueve el blob
    eliminadoAt: timestamp("eliminado_at", { withTimezone: true }),
  },
  (t) => [
    index("documentos_reserva_idx").on(t.reservaId),
    index("documentos_purga_idx").on(t.createdAt),
  ]
);

// ── push_subscriptions — suscripciones web push (y FCM en la fase nativa) ─────
// Una fila por navegador/dispositivo. `endpoint` es único ⇒ upsert idempotente.
// Las revocadas (404/410 del push service, o el usuario las anula) se marcan
// con `revocadaAt` y dejan de recibir envíos; la fila se conserva para auditoría.

export const pushSubscriptions = pgTable(
  "push_subscriptions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    profileId: uuid("profile_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    plataforma: text("plataforma").notNull().default("web"), // 'web' | 'fcm'
    endpoint: text("endpoint").notNull(),
    p256dh: text("p256dh"),
    auth: text("auth"),
    // Solo plataforma='fcm' (shell nativo, Etapa 9): token de dispositivo.
    tokenFcm: text("token_fcm"),
    userAgent: text("user_agent"),
    locale: text("locale"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    revocadaAt: timestamp("revocada_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("push_subscriptions_endpoint_key").on(t.endpoint),
    index("push_subscriptions_profile_idx").on(t.profileId),
  ]
);

// ── Tablas del adaptador de Auth.js ───────────────────────────────────────────
// La tabla de usuarios es `profiles` (arriba). Estas son las auxiliares que
// exige @auth/drizzle-adapter. Con sesión JWT, `sessions` no se usa en runtime
// pero se define para completar el contrato del adaptador.

export const accounts = pgTable(
  "accounts",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    provider: text("provider").notNull(),
    providerAccountId: text("provider_account_id").notNull(),
    refresh_token: text("refresh_token"),
    access_token: text("access_token"),
    expires_at: integer("expires_at"),
    token_type: text("token_type"),
    scope: text("scope"),
    id_token: text("id_token"),
    session_state: text("session_state"),
  },
  (t) => [primaryKey({ columns: [t.provider, t.providerAccountId] })]
);

export const sessions = pgTable("sessions", {
  sessionToken: text("session_token").primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => profiles.id, { onDelete: "cascade" }),
  expires: timestamp("expires", { withTimezone: true }).notNull(),
});

export const verificationTokens = pgTable(
  "verification_tokens",
  {
    identifier: text("identifier").notNull(),
    token: text("token").notNull(),
    expires: timestamp("expires", { withTimezone: true }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.identifier, t.token] })]
);

// ── rate_limits — límite de envíos por clave (IP, email, usuario) ─────────────
// Ventana fija: un único UPSERT atómico (válido con Neon HTTP, sin transacciones)
// incrementa el contador o lo reinicia si la ventana caducó.

export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(),
  count: integer("count").notNull().default(0),
  windowStart: timestamp("window_start", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

// ── Curso de formación de acompañantes ────────────────────────────────────────
// El contenido vive en content/formacion/ (Markdown + JSON); aquí solo el
// progreso de cada alumno, su glosario personal y la evaluación.

export const formacionInscripciones = pgTable("formacion_inscripciones", {
  profileId: uuid("profile_id")
    .primaryKey()
    .references(() => profiles.id, { onDelete: "cascade" }),
  formadorId: uuid("formador_id").references(() => profiles.id, {
    onDelete: "set null",
  }),
  // Sesión en vivo: puntuaciones 0–3 por criterio de la rúbrica.
  sesionPuntuaciones: jsonb("sesion_puntuaciones"),
  sesionNotas: text("sesion_notas"),
  sesionApta: boolean("sesion_apta"),
  sesionEvaluadaAt: timestamp("sesion_evaluada_at", { withTimezone: true }),
  // Evaluación final: respuestas del alumno y calificación de la formadora.
  evaluacionRespuestas: jsonb("evaluacion_respuestas"),
  evaluacionEnviadaAt: timestamp("evaluacion_enviada_at", { withTimezone: true }),
  evaluacionApta: boolean("evaluacion_apta"),
  evaluacionComentario: text("evaluacion_comentario"),
  evaluacionCalificadaAt: timestamp("evaluacion_calificada_at", { withTimezone: true }),
  certificadoAt: timestamp("certificado_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const formacionProgreso = pgTable(
  "formacion_progreso",
  {
    profileId: uuid("profile_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    unidad: text("unidad").notNull(), // "00".."10"
    leidaAt: timestamp("leida_at", { withTimezone: true }),
    testMejorNota: integer("test_mejor_nota"),
    testIntentos: integer("test_intentos").notNull().default(0),
    testAprobadoAt: timestamp("test_aprobado_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.profileId, t.unidad] })]
);

export const formacionGlosarioPersonal = pgTable(
  "formacion_glosario_personal",
  {
    profileId: uuid("profile_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    unidad: text("unidad").notNull(),
    terminoId: text("termino_id").notNull(),
    idioma: text("idioma").notNull(),
    texto: text("texto").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.profileId, t.unidad, t.terminoId, t.idioma] })]
);
