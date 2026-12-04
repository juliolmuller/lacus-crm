-- Locks the table against writes during the copy: without it, a lead written between the copy and the
-- DROP COLUMN would lose its origin. The rollback runs in a transaction (scripts/rollback.ts).
LOCK TABLE "leads" IN SHARE ROW EXCLUSIVE MODE;--> statement-breakpoint
ALTER TABLE "leads" DISABLE TRIGGER "trg_leads_updated_at";--> statement-breakpoint
-- Copies the origin back to data_source without losing it if 0006 is reapplied later: automatic becomes
-- google_places (what the previous code writes) and the others become the enum key itself, which
-- 0006 recognizes. "unknown" writes nothing; data_source stays as it was.
UPDATE "leads" SET "data_source" = CASE WHEN "origin" = 'prospecting_automatic' THEN 'google_places' ELSE "origin"::text END
WHERE "origin" <> 'unknown' AND NOT ("origin" = 'prospecting_automatic' AND COALESCE("data_source", '') IN ('google_places', 'mcp'));--> statement-breakpoint
ALTER TABLE "leads" ENABLE TRIGGER "trg_leads_updated_at";--> statement-breakpoint
ALTER TABLE "leads" DROP COLUMN IF EXISTS "origin";--> statement-breakpoint
DROP TYPE IF EXISTS "public"."lead_origin";
