CREATE TYPE "public"."item_kind" AS ENUM('item', 'kit');--> statement-breakpoint
CREATE TYPE "public"."item_quality" AS ENUM('common', 'rare', 'excellent', 'epic');--> statement-breakpoint
CREATE TYPE "public"."kit_piece_role" AS ENUM('outfit', 'hat', 'weapon');--> statement-breakpoint
CREATE TYPE "public"."user_role" AS ENUM('buyer', 'seller', 'owner');--> statement-breakpoint
CREATE TABLE "categories" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "categories_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"icon" text,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "categories_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "game_servers" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "game_servers_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "game_servers_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "items" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "items_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"kind" "item_kind" DEFAULT 'item' NOT NULL,
	"game_server_id" integer NOT NULL,
	"seller_id" integer NOT NULL,
	"category_id" integer NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"quality" "item_quality" NOT NULL,
	"level" integer,
	"attributes" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"sale_unit" text,
	"price_cents" integer NOT NULL,
	"stock" integer DEFAULT 0 NOT NULL,
	"image_key" text,
	"active" boolean DEFAULT true NOT NULL,
	"ranking_position" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "items_game_server_slug_unique" UNIQUE("game_server_id","slug"),
	CONSTRAINT "items_id_game_server_kind_unique" UNIQUE("id","game_server_id","kind"),
	CONSTRAINT "items_price_cents_not_negative" CHECK (price_cents >= 0),
	CONSTRAINT "items_stock_not_negative" CHECK (stock >= 0),
	CONSTRAINT "items_kit_has_no_stock" CHECK (kind = 'item' OR stock = 0),
	CONSTRAINT "items_ranking_position_positive" CHECK (ranking_position IS NULL OR ranking_position > 0),
	CONSTRAINT "items_level_positive" CHECK (level IS NULL OR level > 0)
);
--> statement-breakpoint
CREATE TABLE "kit_pieces" (
	"kit_id" integer NOT NULL,
	"piece_id" integer NOT NULL,
	"game_server_id" integer NOT NULL,
	"kit_kind" "item_kind" DEFAULT 'kit' NOT NULL,
	"piece_kind" "item_kind" DEFAULT 'item' NOT NULL,
	"role" "kit_piece_role" NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "kit_pieces_kit_id_piece_id_pk" PRIMARY KEY("kit_id","piece_id"),
	CONSTRAINT "kit_pieces_kit_kind_is_kit" CHECK (kit_kind = 'kit'),
	CONSTRAINT "kit_pieces_piece_kind_is_item" CHECK (piece_kind = 'item')
);
--> statement-breakpoint
CREATE TABLE "sellers" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "sellers_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"name" text NOT NULL,
	"user_id" text,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sellers_user_id_unique" UNIQUE("user_id")
);
--> statement-breakpoint
CREATE TABLE "settings" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"delivery_time_text" text NOT NULL,
	"min_order_cents" integer NOT NULL,
	"pix_expiry_minutes" integer NOT NULL,
	"auto_confirm_days" integer NOT NULL,
	"business_hours" text NOT NULL,
	"off_hours_notice" text NOT NULL,
	"whatsapp_url" text,
	"discord_url" text,
	"legal_name" text,
	"legal_tax_id" text,
	"legal_city" text,
	"legal_email" text,
	"terms_text" text,
	"terms_version" integer,
	"terms_updated_at" timestamp with time zone,
	"refund_text" text,
	"refund_version" integer,
	"refund_updated_at" timestamp with time zone,
	"privacy_text" text,
	"privacy_version" integer,
	"privacy_updated_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "settings_single_row" CHECK (id = 1),
	CONSTRAINT "settings_min_order_cents_not_negative" CHECK (min_order_cents >= 0),
	CONSTRAINT "settings_pix_expiry_minutes_positive" CHECK (pix_expiry_minutes > 0),
	CONSTRAINT "settings_auto_confirm_days_positive" CHECK (auto_confirm_days > 0)
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"role" "user_role" DEFAULT 'buyer' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
ALTER TABLE "items" ADD CONSTRAINT "items_game_server_id_game_servers_id_fk" FOREIGN KEY ("game_server_id") REFERENCES "public"."game_servers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "items" ADD CONSTRAINT "items_seller_id_sellers_id_fk" FOREIGN KEY ("seller_id") REFERENCES "public"."sellers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "items" ADD CONSTRAINT "items_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kit_pieces" ADD CONSTRAINT "kit_pieces_kit_fk" FOREIGN KEY ("kit_id","game_server_id","kit_kind") REFERENCES "public"."items"("id","game_server_id","kind") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kit_pieces" ADD CONSTRAINT "kit_pieces_piece_fk" FOREIGN KEY ("piece_id","game_server_id","piece_kind") REFERENCES "public"."items"("id","game_server_id","kind") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sellers" ADD CONSTRAINT "sellers_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "kit_pieces_piece_idx" ON "kit_pieces" USING btree ("piece_id");