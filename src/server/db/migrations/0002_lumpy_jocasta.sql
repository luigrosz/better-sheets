ALTER TABLE "card_blocks" ALTER COLUMN "blocking_card_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "card_blocks" ADD COLUMN "reason" text;--> statement-breakpoint
ALTER TABLE "cards" ADD COLUMN "notes" text;