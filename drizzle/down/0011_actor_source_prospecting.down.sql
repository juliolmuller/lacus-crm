-- Rollback maps the prospecting origin to import, which the rules engine also ignores.
UPDATE "deal_stage_history" SET "source" = 'import' WHERE "source" = 'prospecting';--> statement-breakpoint
ALTER TYPE "public"."actor_source" RENAME TO "actor_source_old";--> statement-breakpoint
CREATE TYPE "public"."actor_source" AS ENUM('ui', 'mcp', 'rule', 'import');--> statement-breakpoint
ALTER TABLE "deal_stage_history" ALTER COLUMN "source" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "deal_stage_history" ALTER COLUMN "source" TYPE "public"."actor_source" USING "source"::text::"public"."actor_source";--> statement-breakpoint
ALTER TABLE "deal_stage_history" ALTER COLUMN "source" SET DEFAULT 'ui';--> statement-breakpoint
DROP TYPE "public"."actor_source_old";
