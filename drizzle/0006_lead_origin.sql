-- Lead origin (docs/DECISIONS.md, "Lead origin"). Expand/contract: the old
-- "data_source" column stays in the database and only the code stops using it, so the
-- previous code keeps working between the migration and the promotion. The DROP comes later.
CREATE TYPE "public"."lead_origin" AS ENUM('prospecting_automatic', 'prospecting_manual', 'referral', 'getninjas', 'website', 'instagram', 'other', 'unknown');--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "origin" "lead_origin" DEFAULT 'unknown' NOT NULL;--> statement-breakpoint
-- O backfill não pode mexer em updated_at (a lista ordena por ele): o trigger fica
-- desligado só durante o UPDATE, dentro da mesma transação da migration.
ALTER TABLE "leads" DISABLE TRIGGER "trg_leads_updated_at";--> statement-breakpoint
-- google_places e mcp (e NULL, manual, import_*) seguem o mapeamento legado. As chaves
-- do próprio enum vêm de um rollback anterior (que as grava em data_source), e voltam intactas.
UPDATE "leads" SET "origin" = CASE WHEN "data_source" IN ('google_places', 'mcp') THEN 'prospecting_automatic'::"lead_origin" ELSE "data_source"::"lead_origin" END
WHERE "data_source" IN ('google_places', 'mcp', 'prospecting_manual', 'referral', 'getninjas', 'website', 'instagram', 'other');--> statement-breakpoint
ALTER TABLE "leads" ENABLE TRIGGER "trg_leads_updated_at";
