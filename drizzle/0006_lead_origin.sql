-- Lead origin (docs/DECISIONS.md, "Origem do lead"). Expand/contract: the old
-- "data_source" column stays in the database and only the code stops using it, so the
-- previous code keeps working between the migration and the promotion. The DROP comes later.
CREATE TYPE "public"."lead_origin" AS ENUM('prospecting_automatic', 'prospecting_manual', 'referral', 'getninjas', 'website', 'instagram', 'other', 'unknown');--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "origin" "lead_origin" DEFAULT 'unknown' NOT NULL;--> statement-breakpoint
-- The backfill must not touch updated_at (the list sorts by it): the trigger is disabled
-- only during the UPDATE, inside the same transaction as the migration.
ALTER TABLE "leads" DISABLE TRIGGER "trg_leads_updated_at";--> statement-breakpoint
-- google_places and mcp (and NULL, manual, import_*) follow the legacy mapping. The enum's
-- own keys come from an earlier rollback (which writes them into data_source) and come back intact.
UPDATE "leads" SET "origin" = CASE WHEN "data_source" IN ('google_places', 'mcp') THEN 'prospecting_automatic'::"lead_origin" ELSE "data_source"::"lead_origin" END
WHERE "data_source" IN ('google_places', 'mcp', 'prospecting_manual', 'referral', 'getninjas', 'website', 'instagram', 'other');--> statement-breakpoint
ALTER TABLE "leads" ENABLE TRIGGER "trg_leads_updated_at";
