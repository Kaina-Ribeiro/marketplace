CREATE TABLE "order_reads" (
	"order_id" integer NOT NULL,
	"user_id" text NOT NULL,
	"last_message_id" integer NOT NULL,
	CONSTRAINT "order_reads_order_id_user_id_pk" PRIMARY KEY("order_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "refunded_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "refunded_by" text;--> statement-breakpoint
ALTER TABLE "order_reads" ADD CONSTRAINT "order_reads_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_reads" ADD CONSTRAINT "order_reads_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_refunded_by_users_id_fk" FOREIGN KEY ("refunded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "orders_to_send_idx" ON "orders" USING btree ("paid_at") WHERE status = 'paid';--> statement-breakpoint
CREATE INDEX "orders_refund_due_idx" ON "orders" USING btree ("paid_at") WHERE status IN ('paid_out_of_stock', 'cancelled') AND refunded_at IS NULL;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_refunded_complete" CHECK ((refunded_at IS NULL) = (refunded_by IS NULL));--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_refunded_is_cancelled" CHECK (refunded_at IS NULL OR status = 'cancelled');