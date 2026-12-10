ALTER TABLE "messages" ADD COLUMN "request_key" uuid;--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_request_unique" UNIQUE("order_id","author_id","request_key");