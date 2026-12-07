-- Backdated history entries (docs/DECISIONS.md). Expand only: nullable columns, no data rewrite; applied automatically.
ALTER TABLE "interactions" ADD COLUMN "recorded_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "reminders" ADD COLUMN "recorded_at" timestamp with time zone;
