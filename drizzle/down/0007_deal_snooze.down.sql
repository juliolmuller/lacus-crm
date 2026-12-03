-- Rollback drops the postponement dates only; the deal rows stay and the previous app version treats those deals as active.
ALTER TABLE "deals" DROP CONSTRAINT IF EXISTS "deals_snooze_consistency_chk";--> statement-breakpoint
ALTER TABLE "deals" DROP COLUMN IF EXISTS "snoozed_at";--> statement-breakpoint
ALTER TABLE "deals" DROP COLUMN IF EXISTS "snoozed_until";
