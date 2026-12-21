CREATE TYPE "public"."payplan_item_kind" AS ENUM('expense', 'saving');--> statement-breakpoint
CREATE TABLE "payplan_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"payplan_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"kind" "payplan_item_kind" NOT NULL,
	"category_id" uuid,
	"label" varchar(80),
	"icon" varchar(64),
	"allocated_amount" bigint NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payplan_items_amount_positive" CHECK ("payplan_items"."allocated_amount" > 0),
	CONSTRAINT "payplan_items_amount_safe" CHECK ("payplan_items"."allocated_amount" <= 9007199254740991),
	CONSTRAINT "payplan_items_sort_non_negative" CHECK ("payplan_items"."sort_order" >= 0),
	CONSTRAINT "payplan_items_kind_valid" CHECK ((
        "payplan_items"."kind" = 'expense'
        and "payplan_items"."category_id" is not null
        and "payplan_items"."label" is null
      ) or (
        "payplan_items"."kind" = 'saving'
        and "payplan_items"."category_id" is null
        and "payplan_items"."label" is not null
        and length(trim("payplan_items"."label")) > 0
      ))
);
--> statement-breakpoint
CREATE TABLE "payplans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"title" varchar(80) NOT NULL,
	"salary_amount" bigint NOT NULL,
	"payday_date" date NOT NULL,
	"next_payday_date" date NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payplans_id_user_id_uidx" UNIQUE("id","user_id"),
	CONSTRAINT "payplans_title_not_blank" CHECK (length(trim("payplans"."title")) > 0),
	CONSTRAINT "payplans_salary_positive" CHECK ("payplans"."salary_amount" > 0),
	CONSTRAINT "payplans_salary_safe" CHECK ("payplans"."salary_amount" <= 9007199254740991),
	CONSTRAINT "payplans_dates_valid" CHECK ("payplans"."next_payday_date" > "payplans"."payday_date")
);
--> statement-breakpoint
ALTER TABLE "payplan_items" ADD CONSTRAINT "payplan_items_payplan_owner_fk" FOREIGN KEY ("payplan_id","user_id") REFERENCES "public"."payplans"("id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payplan_items" ADD CONSTRAINT "payplan_items_category_owner_fk" FOREIGN KEY ("category_id","user_id") REFERENCES "public"."categories"("id","user_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payplans" ADD CONSTRAINT "payplans_user_id_profiles_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "payplan_items_payplan_category_uidx" ON "payplan_items" USING btree ("payplan_id","category_id") WHERE "payplan_items"."category_id" is not null;--> statement-breakpoint
CREATE INDEX "payplan_items_payplan_sort_idx" ON "payplan_items" USING btree ("payplan_id","sort_order","id");--> statement-breakpoint
CREATE INDEX "payplan_items_user_category_idx" ON "payplan_items" USING btree ("user_id","category_id");--> statement-breakpoint
CREATE INDEX "payplans_user_payday_idx" ON "payplans" USING btree ("user_id","payday_date","id");