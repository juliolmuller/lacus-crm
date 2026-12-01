-- Reverter descarta as negociações adiadas (voltam a ficar ativas); o código anterior já as ignorava.
ALTER TABLE "deals" DROP CONSTRAINT IF EXISTS "deals_snooze_consistency_chk";--> statement-breakpoint
ALTER TABLE "deals" DROP COLUMN IF EXISTS "snoozed_at";--> statement-breakpoint
ALTER TABLE "deals" DROP COLUMN IF EXISTS "snoozed_until";
