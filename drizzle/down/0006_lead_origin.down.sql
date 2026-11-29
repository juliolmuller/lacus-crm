-- Trava a tabela contra escritas durante a cópia: sem isso, um lead gravado entre a cópia e o
-- DROP COLUMN perderia a origem. O rollback roda numa transação (scripts/rollback.ts).
LOCK TABLE "leads" IN SHARE ROW EXCLUSIVE MODE;--> statement-breakpoint
ALTER TABLE "leads" DISABLE TRIGGER "trg_leads_updated_at";--> statement-breakpoint
-- Devolve a origem para data_source, sem perdê-la se a 0006 for reaplicada depois: automática vira
-- google_places (o que o código anterior grava) e as demais viram a própria chave do enum, que a
-- 0006 reconhece. "unknown" não grava nada; data_source continua como estava.
UPDATE "leads" SET "data_source" = CASE WHEN "origin" = 'prospecting_automatic' THEN 'google_places' ELSE "origin"::text END
WHERE "origin" <> 'unknown' AND NOT ("origin" = 'prospecting_automatic' AND COALESCE("data_source", '') IN ('google_places', 'mcp'));--> statement-breakpoint
ALTER TABLE "leads" ENABLE TRIGGER "trg_leads_updated_at";--> statement-breakpoint
ALTER TABLE "leads" DROP COLUMN IF EXISTS "origin";--> statement-breakpoint
DROP TYPE IF EXISTS "public"."lead_origin";
