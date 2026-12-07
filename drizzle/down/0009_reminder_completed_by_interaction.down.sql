-- Rollback drops the link; the previous app version ignores it.
DROP INDEX IF EXISTS "reminders_completed_by_interaction_idx";--> statement-breakpoint
ALTER TABLE "reminders" DROP CONSTRAINT IF EXISTS "reminders_completed_by_interaction_id_interactions_id_fk";--> statement-breakpoint
ALTER TABLE "reminders" DROP COLUMN IF EXISTS "completed_by_interaction_id";
