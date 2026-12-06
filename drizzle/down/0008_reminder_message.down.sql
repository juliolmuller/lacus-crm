-- Rollback drops the ready-to-send messages; the reminders stay and the previous app version ignores them.
ALTER TABLE "reminders" DROP CONSTRAINT IF EXISTS "reminders_message_email_only_chk";--> statement-breakpoint
ALTER TABLE "reminders" DROP CONSTRAINT IF EXISTS "reminders_message_body_chk";--> statement-breakpoint
ALTER TABLE "reminders" DROP COLUMN IF EXISTS "message_bcc";--> statement-breakpoint
ALTER TABLE "reminders" DROP COLUMN IF EXISTS "message_subject";--> statement-breakpoint
ALTER TABLE "reminders" DROP COLUMN IF EXISTS "message_body";--> statement-breakpoint
ALTER TABLE "reminders" DROP COLUMN IF EXISTS "message_channel";--> statement-breakpoint
DROP TYPE IF EXISTS "public"."reminder_message_channel";
