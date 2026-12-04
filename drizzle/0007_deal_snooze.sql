-- Postpone deals (docs/DECISIONS.md). Expand only: nullable columns, no data rewrite; applied automatically.
ALTER TABLE "deals" ADD COLUMN "snoozed_until" date;--> statement-breakpoint
ALTER TABLE "deals" ADD COLUMN "snoozed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "deals" ADD CONSTRAINT "deals_snooze_consistency_chk" CHECK (("deals"."snoozed_until" is null) = ("deals"."snoozed_at" is null));
