ALTER TABLE "settings" ADD COLUMN "opens_at_hour" integer DEFAULT 9 NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "closes_at_hour" integer DEFAULT 23 NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD CONSTRAINT "settings_hours_of_one_day" CHECK (opens_at_hour >= 0 AND opens_at_hour < closes_at_hour AND closes_at_hour <= 24);