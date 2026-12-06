-- Ready-to-send messages on reminders (docs/DECISIONS.md). Expand only: nullable columns, no data rewrite; applied automatically.
CREATE TYPE "public"."reminder_message_channel" AS ENUM('whatsapp', 'email', 'other');--> statement-breakpoint
ALTER TABLE "reminders" ADD COLUMN "message_channel" "reminder_message_channel";--> statement-breakpoint
ALTER TABLE "reminders" ADD COLUMN "message_body" text;--> statement-breakpoint
ALTER TABLE "reminders" ADD COLUMN "message_subject" text;--> statement-breakpoint
ALTER TABLE "reminders" ADD COLUMN "message_bcc" text;--> statement-breakpoint
ALTER TABLE "reminders" ADD CONSTRAINT "reminders_message_body_chk" CHECK (("reminders"."message_channel" is null) = ("reminders"."message_body" is null));--> statement-breakpoint
ALTER TABLE "reminders" ADD CONSTRAINT "reminders_message_email_only_chk" CHECK ("reminders"."message_channel" is not distinct from 'email' or ("reminders"."message_subject" is null and "reminders"."message_bcc" is null));