UPDATE "leads" SET "data_source" = CASE "origin" WHEN 'prospecting_automatic' THEN 'google_places' ELSE 'manual' END WHERE "data_source" IS NULL AND "origin" <> 'unknown';--> statement-breakpoint
ALTER TABLE "leads" DROP COLUMN IF EXISTS "origin";--> statement-breakpoint
DROP TYPE IF EXISTS "public"."lead_origin";
