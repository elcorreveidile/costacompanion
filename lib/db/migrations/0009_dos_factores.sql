ALTER TABLE "profiles" ADD COLUMN "totp_secreto" text;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "totp_ultimo_paso" bigint;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "totp_recuperacion" text[];--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "totp_pendiente" text;