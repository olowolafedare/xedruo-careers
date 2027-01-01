-- Applying on Hireuo: forms, documents, employer systems and delivery. Only adds new tables and one document type, and is safe to run twice.
ALTER TYPE "public"."candidate_document_type" ADD VALUE IF NOT EXISTS 'cover_letter';--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "hireuo_application_deliveries" (
	"application_id" uuid PRIMARY KEY NOT NULL,
	"channel" text NOT NULL,
	"integration_id" uuid,
	"target" jsonb NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"next_attempt_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_attempt_at" timestamp with time zone,
	"delivered_at" timestamp with time zone,
	"external_id" text,
	"last_error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hireuo_application_deliveries_channel_valid" CHECK ("hireuo_application_deliveries"."channel" IN ('greenhouse', 'lever', 'webhook', 'email')),
	CONSTRAINT "hireuo_application_deliveries_status_valid" CHECK ("hireuo_application_deliveries"."status" IN ('pending', 'sending', 'delivered', 'failed'))
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "hireuo_application_documents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"application_id" uuid NOT NULL,
	"document_id" uuid NOT NULL,
	"purpose" text NOT NULL,
	"label" text NOT NULL,
	"question_key" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hireuo_application_documents_purpose_valid" CHECK ("hireuo_application_documents"."purpose" IN ('resume', 'cover_letter', 'requested', 'answer'))
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "hireuo_application_submissions" (
	"application_id" uuid PRIMARY KEY NOT NULL,
	"reference" text NOT NULL,
	"full_name" text NOT NULL,
	"email" text NOT NULL,
	"phone" text,
	"location" text,
	"linkedin_url" text,
	"portfolio_url" text,
	"answers" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"consents" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"employer_name" text NOT NULL,
	"consent_at" timestamp with time zone NOT NULL,
	"confirmation_email" text DEFAULT 'pending' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hireuo_application_submissions_reference_unique" UNIQUE("reference"),
	CONSTRAINT "hireuo_application_submissions_confirmation_valid" CHECK ("hireuo_application_submissions"."confirmation_email" IN ('pending', 'sent', 'failed', 'off'))
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "hireuo_employer_integrations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"provider" text NOT NULL,
	"board" text,
	"region" text DEFAULT 'global' NOT NULL,
	"endpoint_url" text,
	"secret_encrypted" text NOT NULL,
	"imported_jobs" text DEFAULT 'not_requested' NOT NULL,
	"reviewed_by" uuid,
	"reviewed_at" timestamp with time zone,
	"last_delivered_at" timestamp with time zone,
	"last_error" text,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hireuo_employer_integrations_provider_valid" CHECK ("hireuo_employer_integrations"."provider" IN ('greenhouse', 'lever', 'webhook')),
	CONSTRAINT "hireuo_employer_integrations_region_valid" CHECK ("hireuo_employer_integrations"."region" IN ('global', 'eu')),
	CONSTRAINT "hireuo_employer_integrations_imported_valid" CHECK ("hireuo_employer_integrations"."imported_jobs" IN ('not_requested', 'requested', 'approved', 'rejected')),
	CONSTRAINT "hireuo_employer_integrations_target_present" CHECK (("hireuo_employer_integrations"."provider" = 'webhook' AND "hireuo_employer_integrations"."endpoint_url" IS NOT NULL) OR ("hireuo_employer_integrations"."provider" <> 'webhook' AND "hireuo_employer_integrations"."board" IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "hireuo_job_application_settings" (
	"job_id" uuid PRIMARY KEY NOT NULL,
	"resume_rule" text DEFAULT 'required' NOT NULL,
	"cover_letter_rule" text DEFAULT 'optional' NOT NULL,
	"documents" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"application_email" text,
	"external_posting_id" text,
	"updated_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hireuo_job_application_settings_resume_valid" CHECK ("hireuo_job_application_settings"."resume_rule" IN ('off', 'optional', 'required')),
	CONSTRAINT "hireuo_job_application_settings_cover_valid" CHECK ("hireuo_job_application_settings"."cover_letter_rule" IN ('off', 'optional', 'required'))
);
--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "hireuo_application_deliveries" ADD CONSTRAINT "hireuo_application_deliveries_application_id_hireuo_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."hireuo_applications"("id") ON DELETE cascade ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "hireuo_application_deliveries" ADD CONSTRAINT "hireuo_application_deliveries_integration_id_hireuo_employer_integrations_id_fk" FOREIGN KEY ("integration_id") REFERENCES "public"."hireuo_employer_integrations"("id") ON DELETE set null ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "hireuo_application_documents" ADD CONSTRAINT "hireuo_application_documents_application_id_hireuo_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."hireuo_applications"("id") ON DELETE cascade ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "hireuo_application_documents" ADD CONSTRAINT "hireuo_application_documents_document_id_hireuo_candidate_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."hireuo_candidate_documents"("id") ON DELETE no action ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "hireuo_application_submissions" ADD CONSTRAINT "hireuo_application_submissions_application_id_hireuo_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."hireuo_applications"("id") ON DELETE cascade ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "hireuo_employer_integrations" ADD CONSTRAINT "hireuo_employer_integrations_company_id_hireuo_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."hireuo_companies"("id") ON DELETE cascade ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "hireuo_employer_integrations" ADD CONSTRAINT "hireuo_employer_integrations_reviewed_by_hireuo_accounts_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."hireuo_accounts"("id") ON DELETE set null ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "hireuo_employer_integrations" ADD CONSTRAINT "hireuo_employer_integrations_created_by_hireuo_accounts_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."hireuo_accounts"("id") ON DELETE set null ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "hireuo_job_application_settings" ADD CONSTRAINT "hireuo_job_application_settings_job_id_hireuo_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."hireuo_jobs"("id") ON DELETE cascade ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "hireuo_job_application_settings" ADD CONSTRAINT "hireuo_job_application_settings_updated_by_hireuo_accounts_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."hireuo_accounts"("id") ON DELETE set null ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "hireuo_application_deliveries_due_idx" ON "hireuo_application_deliveries" USING btree ("next_attempt_at") WHERE "hireuo_application_deliveries"."status" IN ('pending', 'sending');--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "hireuo_application_deliveries_status_idx" ON "hireuo_application_deliveries" USING btree ("status","updated_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "hireuo_application_documents_application_idx" ON "hireuo_application_documents" USING btree ("application_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "hireuo_application_documents_document_idx" ON "hireuo_application_documents" USING btree ("document_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "hireuo_application_submissions_confirmation_idx" ON "hireuo_application_submissions" USING btree ("created_at") WHERE "hireuo_application_submissions"."confirmation_email" = 'pending';--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "hireuo_employer_integrations_company_uidx" ON "hireuo_employer_integrations" USING btree ("company_id");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "hireuo_employer_integrations_board_uidx" ON "hireuo_employer_integrations" USING btree ("provider","region",lower("board")) WHERE "hireuo_employer_integrations"."imported_jobs" = 'approved';
