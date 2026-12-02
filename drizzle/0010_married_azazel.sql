CREATE TYPE "public"."job_submission_source" AS ENUM('whatsapp', 'email', 'web_form', 'api', 'referral');--> statement-breakpoint
CREATE TYPE "public"."job_submission_status" AS ENUM('pending', 'under_review', 'approved', 'rejected', 'published', 'archived');--> statement-breakpoint
CREATE TABLE "hireuo_submitted_jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"source" "job_submission_source" DEFAULT 'web_form' NOT NULL,
	"source_reference" text,
	"title" text NOT NULL,
	"company_name" text NOT NULL,
	"company_website" text,
	"company_email" text,
	"company_phone" text,
	"description" text NOT NULL,
	"requirements" text,
	"responsibilities" text,
	"location" text,
	"country_id" uuid,
	"state_id" uuid,
	"city_id" uuid,
	"employment_type" "employment_type",
	"workplace_type" "workplace_type",
	"salary_min" integer,
	"salary_max" integer,
	"salary_currency" text,
	"experience_level" "experience_level",
	"application_url" text,
	"application_email" text,
	"contact_name" text,
	"contact_email" text,
	"contact_phone" text,
	"submitted_by_account_id" uuid,
	"raw_message" text,
	"status" "job_submission_status" DEFAULT 'pending' NOT NULL,
	"reviewed_by" uuid,
	"reviewed_at" timestamp with time zone,
	"review_note" text,
	"published_job_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "hireuo_candidate_profiles" ADD COLUMN "profile_picture_key" text;--> statement-breakpoint
ALTER TABLE "hireuo_submitted_jobs" ADD CONSTRAINT "hireuo_submitted_jobs_country_id_hireuo_countries_id_fk" FOREIGN KEY ("country_id") REFERENCES "public"."hireuo_countries"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hireuo_submitted_jobs" ADD CONSTRAINT "hireuo_submitted_jobs_state_id_hireuo_states_id_fk" FOREIGN KEY ("state_id") REFERENCES "public"."hireuo_states"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hireuo_submitted_jobs" ADD CONSTRAINT "hireuo_submitted_jobs_city_id_hireuo_cities_id_fk" FOREIGN KEY ("city_id") REFERENCES "public"."hireuo_cities"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hireuo_submitted_jobs" ADD CONSTRAINT "hireuo_submitted_jobs_submitted_by_account_id_hireuo_accounts_id_fk" FOREIGN KEY ("submitted_by_account_id") REFERENCES "public"."hireuo_accounts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hireuo_submitted_jobs" ADD CONSTRAINT "hireuo_submitted_jobs_reviewed_by_hireuo_accounts_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."hireuo_accounts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hireuo_submitted_jobs" ADD CONSTRAINT "hireuo_submitted_jobs_published_job_id_hireuo_jobs_id_fk" FOREIGN KEY ("published_job_id") REFERENCES "public"."hireuo_jobs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "hireuo_submitted_jobs_status_idx" ON "hireuo_submitted_jobs" USING btree ("status");--> statement-breakpoint
CREATE INDEX "hireuo_submitted_jobs_source_idx" ON "hireuo_submitted_jobs" USING btree ("source");--> statement-breakpoint
CREATE INDEX "hireuo_submitted_jobs_submitted_by_idx" ON "hireuo_submitted_jobs" USING btree ("submitted_by_account_id");--> statement-breakpoint
CREATE INDEX "hireuo_submitted_jobs_reviewed_by_idx" ON "hireuo_submitted_jobs" USING btree ("reviewed_by");--> statement-breakpoint
CREATE INDEX "hireuo_submitted_jobs_created_idx" ON "hireuo_submitted_jobs" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "hireuo_submitted_jobs_country_idx" ON "hireuo_submitted_jobs" USING btree ("country_id");