-- Rollback drops the backdated marker; entries keep their dates and the previous app version ignores the column.
ALTER TABLE "reminders" DROP COLUMN IF EXISTS "recorded_at";--> statement-breakpoint
ALTER TABLE "interactions" DROP COLUMN IF EXISTS "recorded_at";
