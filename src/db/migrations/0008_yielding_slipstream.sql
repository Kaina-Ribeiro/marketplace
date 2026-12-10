ALTER TABLE "messages" DROP CONSTRAINT "messages_text_length";--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "photo_key" text;--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "photo_width" integer;--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "photo_height" integer;--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_photo_unique" UNIQUE("photo_key");--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_photo_complete" CHECK (num_nonnulls(photo_key, photo_width, photo_height) IN (0, 3));--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_text_length" CHECK (char_length(text) <= 1000 AND (text <> '' OR photo_key IS NOT NULL));