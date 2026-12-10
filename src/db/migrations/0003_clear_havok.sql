CREATE TYPE "public"."order_status" AS ENUM('awaiting_payment', 'paid', 'paid_out_of_stock', 'shipped', 'delivered', 'expired', 'cancelled');--> statement-breakpoint
CREATE TABLE "orders" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "orders_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"number" integer GENERATED ALWAYS AS IDENTITY (sequence name "orders_number_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1001 CACHE 1),
	"buyer_id" text NOT NULL,
	"seller_id" integer NOT NULL,
	"game_server_id" integer NOT NULL,
	"item_id" integer NOT NULL,
	"item_name" text NOT NULL,
	"item_price_cents" integer NOT NULL,
	"item_image_key" text,
	"stock_item_ids" integer[] NOT NULL,
	"quantity" integer NOT NULL,
	"total_cents" integer NOT NULL,
	"nick" text NOT NULL,
	"level20_confirmed_at" timestamp with time zone NOT NULL,
	"terms_version" integer NOT NULL,
	"terms_accepted_at" timestamp with time zone NOT NULL,
	"status" "order_status" DEFAULT 'awaiting_payment' NOT NULL,
	"provider" text,
	"provider_payment_id" text,
	"qr_code" text,
	"copy_paste_code" text,
	"expires_at" timestamp with time zone NOT NULL,
	"paid_at" timestamp with time zone,
	"shipped_at" timestamp with time zone,
	"delivered_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "orders_number_unique" UNIQUE("number"),
	CONSTRAINT "orders_provider_payment_unique" UNIQUE("provider","provider_payment_id"),
	CONSTRAINT "orders_quantity_positive" CHECK (quantity > 0),
	CONSTRAINT "orders_item_price_cents_positive" CHECK (item_price_cents > 0),
	CONSTRAINT "orders_total_cents" CHECK (total_cents = item_price_cents::bigint * quantity),
	CONSTRAINT "orders_nick_trimmed" CHECK (nick <> '' AND nick !~ '^[[:space:]]|[[:space:]]$'),
	CONSTRAINT "orders_stock_item_ids" CHECK (cardinality(stock_item_ids) > 0 AND array_position(stock_item_ids, NULL) IS NULL),
	CONSTRAINT "orders_provider_payment_complete" CHECK ((provider IS NULL) = (provider_payment_id IS NULL)),
	CONSTRAINT "orders_paid_at_matches_status" CHECK ((status IN ('awaiting_payment', 'expired')) = (paid_at IS NULL)),
	CONSTRAINT "orders_paid_has_payment" CHECK (paid_at IS NULL OR provider_payment_id IS NOT NULL),
	CONSTRAINT "orders_shipped_at_matches_status" CHECK (status = 'cancelled' OR (status IN ('shipped', 'delivered')) = (shipped_at IS NOT NULL)),
	CONSTRAINT "orders_delivered_at_matches_status" CHECK ((status = 'delivered') = (delivered_at IS NOT NULL))
);
--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_buyer_id_users_id_fk" FOREIGN KEY ("buyer_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_seller_id_sellers_id_fk" FOREIGN KEY ("seller_id") REFERENCES "public"."sellers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_game_server_id_game_servers_id_fk" FOREIGN KEY ("game_server_id") REFERENCES "public"."game_servers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_item_id_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "orders_buyer_idx" ON "orders" USING btree ("buyer_id","id");--> statement-breakpoint
CREATE INDEX "orders_seller_idx" ON "orders" USING btree ("seller_id","id");--> statement-breakpoint
CREATE INDEX "orders_to_expire_idx" ON "orders" USING btree ("expires_at") WHERE status = 'awaiting_payment';--> statement-breakpoint
CREATE INDEX "orders_to_confirm_idx" ON "orders" USING btree ("shipped_at") WHERE status = 'shipped';