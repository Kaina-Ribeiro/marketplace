CREATE TABLE "last_nicks" (
	"user_id" text NOT NULL,
	"game_server_id" integer NOT NULL,
	"nick" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "last_nicks_user_id_game_server_id_pk" PRIMARY KEY("user_id","game_server_id"),
	CONSTRAINT "last_nicks_nick_trimmed" CHECK (nick <> '' AND nick !~ '^[[:space:]]|[[:space:]]$')
);
--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "checkout_key" uuid DEFAULT gen_random_uuid() NOT NULL;--> statement-breakpoint
ALTER TABLE "last_nicks" ADD CONSTRAINT "last_nicks_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "last_nicks" ADD CONSTRAINT "last_nicks_game_server_id_game_servers_id_fk" FOREIGN KEY ("game_server_id") REFERENCES "public"."game_servers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_checkout_unique" UNIQUE("buyer_id","checkout_key","item_id","quantity","nick");