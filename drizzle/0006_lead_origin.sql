-- Origem do lead (docs/DECISIONS.md, "Origem do lead"). Expand/contract: a coluna
-- antiga "data_source" continua no banco, só o código deixa de usá-la, para o código
-- anterior seguir funcionando entre a migration e a promoção. O DROP vem depois.
CREATE TYPE "public"."lead_origin" AS ENUM('prospecting_automatic', 'prospecting_manual', 'referral', 'getninjas', 'website', 'instagram', 'other', 'unknown');--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "origin" "lead_origin" DEFAULT 'unknown' NOT NULL;--> statement-breakpoint
UPDATE "leads" SET "origin" = 'prospecting_automatic' WHERE "data_source" IN ('google_places', 'mcp');
