CREATE TABLE "formacion_glosario_personal" (
	"profile_id" uuid NOT NULL,
	"unidad" text NOT NULL,
	"termino_id" text NOT NULL,
	"idioma" text NOT NULL,
	"texto" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "formacion_glosario_personal_profile_id_unidad_termino_id_idioma_pk" PRIMARY KEY("profile_id","unidad","termino_id","idioma")
);
--> statement-breakpoint
CREATE TABLE "formacion_inscripciones" (
	"profile_id" uuid PRIMARY KEY NOT NULL,
	"formador_id" uuid,
	"sesion_puntuaciones" jsonb,
	"sesion_notas" text,
	"sesion_apta" boolean,
	"sesion_evaluada_at" timestamp with time zone,
	"evaluacion_respuestas" jsonb,
	"evaluacion_enviada_at" timestamp with time zone,
	"evaluacion_apta" boolean,
	"evaluacion_comentario" text,
	"evaluacion_calificada_at" timestamp with time zone,
	"certificado_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "formacion_progreso" (
	"profile_id" uuid NOT NULL,
	"unidad" text NOT NULL,
	"leida_at" timestamp with time zone,
	"test_mejor_nota" integer,
	"test_intentos" integer DEFAULT 0 NOT NULL,
	"test_aprobado_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "formacion_progreso_profile_id_unidad_pk" PRIMARY KEY("profile_id","unidad")
);
--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "es_formador" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "formacion_glosario_personal" ADD CONSTRAINT "formacion_glosario_personal_profile_id_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "formacion_inscripciones" ADD CONSTRAINT "formacion_inscripciones_profile_id_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "formacion_inscripciones" ADD CONSTRAINT "formacion_inscripciones_formador_id_profiles_id_fk" FOREIGN KEY ("formador_id") REFERENCES "public"."profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "formacion_progreso" ADD CONSTRAINT "formacion_progreso_profile_id_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;