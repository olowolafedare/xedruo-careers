-- Admin control panel and verification badges. Only adds new tables, and is safe to run twice.
CREATE TABLE IF NOT EXISTS "hireuo_admin_holds" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"entity_type" text NOT NULL,
	"entity_id" uuid NOT NULL,
	"reason" text NOT NULL,
	"placed_by" uuid,
	"placed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"lifted_by" uuid,
	"lifted_at" timestamp with time zone,
	CONSTRAINT "hireuo_admin_holds_type_valid" CHECK ("hireuo_admin_holds"."entity_type" IN ('account', 'job'))
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "hireuo_badge_applications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid,
	"company_id" uuid,
	"route" text NOT NULL,
	"status" text NOT NULL,
	"plan" text,
	"legal_name" text,
	"registration_number" text,
	"address" text,
	"link" text,
	"contact_email" text,
	"statement" text,
	"invite_message" text,
	"invited_by" uuid,
	"invited_at" timestamp with time zone,
	"submitted_by" uuid,
	"submitted_at" timestamp with time zone,
	"review_due_at" timestamp with time zone,
	"reviewed_by" uuid,
	"reviewed_at" timestamp with time zone,
	"review_note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hireuo_badge_applications_one_subject" CHECK (("hireuo_badge_applications"."account_id" IS NULL) <> ("hireuo_badge_applications"."company_id" IS NULL)),
	CONSTRAINT "hireuo_badge_applications_route_valid" CHECK ("hireuo_badge_applications"."route" IN ('invited', 'paid')),
	CONSTRAINT "hireuo_badge_applications_status_valid" CHECK ("hireuo_badge_applications"."status" IN ('invited', 'awaiting_payment', 'submitted', 'information_requested', 'approved', 'rejected', 'withdrawn')),
	CONSTRAINT "hireuo_badge_applications_plan_valid" CHECK ("hireuo_badge_applications"."plan" IS NULL OR "hireuo_badge_applications"."plan" IN ('monthly', 'quarterly', 'half_yearly', 'yearly'))
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "hireuo_badge_documents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"application_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"original_name" text NOT NULL,
	"object_key" text NOT NULL,
	"mime_type" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hireuo_badge_documents_object_key_unique" UNIQUE("object_key"),
	CONSTRAINT "hireuo_badge_documents_kind_valid" CHECK ("hireuo_badge_documents"."kind" IN ('id_front', 'id_back', 'business_certificate', 'supporting'))
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "hireuo_badge_payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"application_id" uuid,
	"badge_id" uuid,
	"payer_account_id" uuid,
	"provider" text NOT NULL,
	"reference" text NOT NULL,
	"plan" text NOT NULL,
	"amount" integer NOT NULL,
	"currency" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"paid_at" timestamp with time zone,
	"recorded_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hireuo_badge_payments_reference_unique" UNIQUE("reference"),
	CONSTRAINT "hireuo_badge_payments_amount_positive" CHECK ("hireuo_badge_payments"."amount" > 0),
	CONSTRAINT "hireuo_badge_payments_status_valid" CHECK ("hireuo_badge_payments"."status" IN ('pending', 'paid', 'failed', 'refund_due', 'refunded'))
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "hireuo_badges" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid,
	"company_id" uuid,
	"route" text NOT NULL,
	"plan" text,
	"application_id" uuid,
	"granted_by" uuid,
	"starts_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone,
	"ended_at" timestamp with time zone,
	"ended_by" uuid,
	"ended_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hireuo_badges_one_subject" CHECK (("hireuo_badges"."account_id" IS NULL) <> ("hireuo_badges"."company_id" IS NULL)),
	CONSTRAINT "hireuo_badges_route_valid" CHECK ("hireuo_badges"."route" IN ('invited', 'paid', 'granted'))
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "hireuo_site_settings" (
	"key" text PRIMARY KEY NOT NULL,
	"value" jsonb NOT NULL,
	"updated_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "hireuo_admin_holds" ADD CONSTRAINT "hireuo_admin_holds_placed_by_hireuo_accounts_id_fk" FOREIGN KEY ("placed_by") REFERENCES "public"."hireuo_accounts"("id") ON DELETE set null ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "hireuo_admin_holds" ADD CONSTRAINT "hireuo_admin_holds_lifted_by_hireuo_accounts_id_fk" FOREIGN KEY ("lifted_by") REFERENCES "public"."hireuo_accounts"("id") ON DELETE set null ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "hireuo_badge_applications" ADD CONSTRAINT "hireuo_badge_applications_account_id_hireuo_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."hireuo_accounts"("id") ON DELETE cascade ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "hireuo_badge_applications" ADD CONSTRAINT "hireuo_badge_applications_company_id_hireuo_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."hireuo_companies"("id") ON DELETE cascade ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "hireuo_badge_applications" ADD CONSTRAINT "hireuo_badge_applications_invited_by_hireuo_accounts_id_fk" FOREIGN KEY ("invited_by") REFERENCES "public"."hireuo_accounts"("id") ON DELETE set null ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "hireuo_badge_applications" ADD CONSTRAINT "hireuo_badge_applications_submitted_by_hireuo_accounts_id_fk" FOREIGN KEY ("submitted_by") REFERENCES "public"."hireuo_accounts"("id") ON DELETE set null ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "hireuo_badge_applications" ADD CONSTRAINT "hireuo_badge_applications_reviewed_by_hireuo_accounts_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."hireuo_accounts"("id") ON DELETE set null ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "hireuo_badge_documents" ADD CONSTRAINT "hireuo_badge_documents_application_id_hireuo_badge_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."hireuo_badge_applications"("id") ON DELETE cascade ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "hireuo_badge_payments" ADD CONSTRAINT "hireuo_badge_payments_application_id_hireuo_badge_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."hireuo_badge_applications"("id") ON DELETE set null ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "hireuo_badge_payments" ADD CONSTRAINT "hireuo_badge_payments_badge_id_hireuo_badges_id_fk" FOREIGN KEY ("badge_id") REFERENCES "public"."hireuo_badges"("id") ON DELETE set null ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "hireuo_badge_payments" ADD CONSTRAINT "hireuo_badge_payments_payer_account_id_hireuo_accounts_id_fk" FOREIGN KEY ("payer_account_id") REFERENCES "public"."hireuo_accounts"("id") ON DELETE set null ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "hireuo_badge_payments" ADD CONSTRAINT "hireuo_badge_payments_recorded_by_hireuo_accounts_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."hireuo_accounts"("id") ON DELETE set null ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "hireuo_badges" ADD CONSTRAINT "hireuo_badges_account_id_hireuo_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."hireuo_accounts"("id") ON DELETE cascade ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "hireuo_badges" ADD CONSTRAINT "hireuo_badges_company_id_hireuo_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."hireuo_companies"("id") ON DELETE cascade ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "hireuo_badges" ADD CONSTRAINT "hireuo_badges_application_id_hireuo_badge_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."hireuo_badge_applications"("id") ON DELETE set null ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "hireuo_badges" ADD CONSTRAINT "hireuo_badges_granted_by_hireuo_accounts_id_fk" FOREIGN KEY ("granted_by") REFERENCES "public"."hireuo_accounts"("id") ON DELETE set null ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "hireuo_badges" ADD CONSTRAINT "hireuo_badges_ended_by_hireuo_accounts_id_fk" FOREIGN KEY ("ended_by") REFERENCES "public"."hireuo_accounts"("id") ON DELETE set null ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "hireuo_site_settings" ADD CONSTRAINT "hireuo_site_settings_updated_by_hireuo_accounts_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."hireuo_accounts"("id") ON DELETE set null ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "hireuo_admin_holds_active_uidx" ON "hireuo_admin_holds" USING btree ("entity_type","entity_id") WHERE "hireuo_admin_holds"."lifted_at" IS NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "hireuo_badge_applications_status_due_idx" ON "hireuo_badge_applications" USING btree ("status","review_due_at");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "hireuo_badge_applications_open_account_uidx" ON "hireuo_badge_applications" USING btree ("account_id") WHERE "hireuo_badge_applications"."account_id" IS NOT NULL AND "hireuo_badge_applications"."status" IN ('invited', 'awaiting_payment', 'submitted', 'information_requested');--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "hireuo_badge_applications_open_company_uidx" ON "hireuo_badge_applications" USING btree ("company_id") WHERE "hireuo_badge_applications"."company_id" IS NOT NULL AND "hireuo_badge_applications"."status" IN ('invited', 'awaiting_payment', 'submitted', 'information_requested');--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "hireuo_badge_documents_application_idx" ON "hireuo_badge_documents" USING btree ("application_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "hireuo_badge_payments_application_idx" ON "hireuo_badge_payments" USING btree ("application_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "hireuo_badge_payments_status_idx" ON "hireuo_badge_payments" USING btree ("status","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "hireuo_badges_active_account_uidx" ON "hireuo_badges" USING btree ("account_id") WHERE "hireuo_badges"."account_id" IS NOT NULL AND "hireuo_badges"."ended_at" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "hireuo_badges_active_company_uidx" ON "hireuo_badges" USING btree ("company_id") WHERE "hireuo_badges"."company_id" IS NOT NULL AND "hireuo_badges"."ended_at" IS NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "hireuo_badges_expiry_idx" ON "hireuo_badges" USING btree ("expires_at");