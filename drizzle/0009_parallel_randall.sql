CREATE TYPE "public"."hireuo_interview_format" AS ENUM('video', 'phone', 'onsite');--> statement-breakpoint
CREATE TYPE "public"."hireuo_interview_status" AS ENUM('scheduled', 'completed', 'cancelled');--> statement-breakpoint
CREATE TABLE "hireuo_cities" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"state_id" uuid,
	"country_id" uuid NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"display_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "hireuo_countries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"code" text NOT NULL,
	"code3" text,
	"currency_code" text NOT NULL,
	"currency_symbol" text NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"display_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hireuo_countries_slug_unique" UNIQUE("slug"),
	CONSTRAINT "hireuo_countries_code_unique" UNIQUE("code"),
	CONSTRAINT "hireuo_countries_code3_unique" UNIQUE("code3")
);
--> statement-breakpoint
CREATE TABLE "hireuo_industries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"description" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"display_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hireuo_industries_name_unique" UNIQUE("name"),
	CONSTRAINT "hireuo_industries_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "hireuo_interviews" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"application_id" uuid NOT NULL,
	"scheduled_by_account_id" uuid NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"duration_minutes" integer DEFAULT 30 NOT NULL,
	"format" "hireuo_interview_format" DEFAULT 'video' NOT NULL,
	"location" text,
	"notes" text,
	"status" "hireuo_interview_status" DEFAULT 'scheduled' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hireuo_interviews_duration_valid" CHECK ("hireuo_interviews"."duration_minutes" BETWEEN 10 AND 480)
);
--> statement-breakpoint
CREATE TABLE "hireuo_job_industry_assignments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"job_id" uuid NOT NULL,
	"industry_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "hireuo_job_profession_assignments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"job_id" uuid NOT NULL,
	"profession_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "hireuo_job_provider_mappings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"provider_id" uuid NOT NULL,
	"external_job_id" text NOT NULL,
	"external_job_url" text,
	"application_url" text,
	"hireuo_job_id" uuid,
	"raw_payload" jsonb,
	"sync_status" text DEFAULT 'pending' NOT NULL,
	"last_synced_at" timestamp with time zone,
	"error_message" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "hireuo_job_providers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"base_url" text,
	"api_endpoint" text,
	"auth_config" jsonb,
	"is_active" boolean DEFAULT true NOT NULL,
	"sync_frequency_hours" integer DEFAULT 24 NOT NULL,
	"last_synced_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hireuo_job_providers_name_unique" UNIQUE("name"),
	CONSTRAINT "hireuo_job_providers_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "hireuo_job_skills" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"job_id" uuid NOT NULL,
	"skill_id" uuid NOT NULL,
	"is_required" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "hireuo_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"application_id" uuid NOT NULL,
	"sender_account_id" uuid NOT NULL,
	"recipient_account_id" uuid NOT NULL,
	"body" text NOT NULL,
	"read_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hireuo_messages_body_not_blank" CHECK (length(trim("hireuo_messages"."body")) > 0),
	CONSTRAINT "hireuo_messages_distinct_participants" CHECK ("hireuo_messages"."sender_account_id" <> "hireuo_messages"."recipient_account_id")
);
--> statement-breakpoint
CREATE TABLE "hireuo_professions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"industry_id" uuid,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"description" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"display_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hireuo_professions_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "hireuo_skills" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"category" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hireuo_skills_name_unique" UNIQUE("name"),
	CONSTRAINT "hireuo_skills_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "hireuo_states" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"country_id" uuid NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"code" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"display_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "hireuo_jobs" ADD COLUMN "country_id" uuid;--> statement-breakpoint
ALTER TABLE "hireuo_jobs" ADD COLUMN "state_id" uuid;--> statement-breakpoint
ALTER TABLE "hireuo_jobs" ADD COLUMN "city_id" uuid;--> statement-breakpoint
ALTER TABLE "hireuo_jobs" ADD COLUMN "expires_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "hireuo_jobs" ADD COLUMN "provider_id" uuid;--> statement-breakpoint
ALTER TABLE "hireuo_jobs" ADD COLUMN "external_job_id" text;--> statement-breakpoint
ALTER TABLE "hireuo_jobs" ADD COLUMN "original_job_url" text;--> statement-breakpoint
ALTER TABLE "hireuo_jobs" ADD COLUMN "application_url" text;--> statement-breakpoint
ALTER TABLE "hireuo_jobs" ADD COLUMN "original_published_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "hireuo_jobs" ADD COLUMN "last_synced_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "hireuo_jobs" ADD COLUMN "remote_eligible_countries" jsonb;--> statement-breakpoint
ALTER TABLE "hireuo_jobs" ADD COLUMN "meta_title" text;--> statement-breakpoint
ALTER TABLE "hireuo_jobs" ADD COLUMN "meta_description" text;--> statement-breakpoint
ALTER TABLE "hireuo_cities" ADD CONSTRAINT "hireuo_cities_state_id_hireuo_states_id_fk" FOREIGN KEY ("state_id") REFERENCES "public"."hireuo_states"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hireuo_cities" ADD CONSTRAINT "hireuo_cities_country_id_hireuo_countries_id_fk" FOREIGN KEY ("country_id") REFERENCES "public"."hireuo_countries"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hireuo_interviews" ADD CONSTRAINT "hireuo_interviews_application_id_hireuo_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."hireuo_applications"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hireuo_interviews" ADD CONSTRAINT "hireuo_interviews_scheduled_by_account_id_hireuo_accounts_id_fk" FOREIGN KEY ("scheduled_by_account_id") REFERENCES "public"."hireuo_accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hireuo_job_industry_assignments" ADD CONSTRAINT "hireuo_job_industry_assignments_job_id_hireuo_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."hireuo_jobs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hireuo_job_industry_assignments" ADD CONSTRAINT "hireuo_job_industry_assignments_industry_id_hireuo_industries_id_fk" FOREIGN KEY ("industry_id") REFERENCES "public"."hireuo_industries"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hireuo_job_profession_assignments" ADD CONSTRAINT "hireuo_job_profession_assignments_job_id_hireuo_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."hireuo_jobs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hireuo_job_profession_assignments" ADD CONSTRAINT "hireuo_job_profession_assignments_profession_id_hireuo_professions_id_fk" FOREIGN KEY ("profession_id") REFERENCES "public"."hireuo_professions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hireuo_job_provider_mappings" ADD CONSTRAINT "hireuo_job_provider_mappings_provider_id_hireuo_job_providers_id_fk" FOREIGN KEY ("provider_id") REFERENCES "public"."hireuo_job_providers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hireuo_job_provider_mappings" ADD CONSTRAINT "hireuo_job_provider_mappings_hireuo_job_id_hireuo_jobs_id_fk" FOREIGN KEY ("hireuo_job_id") REFERENCES "public"."hireuo_jobs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hireuo_job_skills" ADD CONSTRAINT "hireuo_job_skills_job_id_hireuo_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."hireuo_jobs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hireuo_job_skills" ADD CONSTRAINT "hireuo_job_skills_skill_id_hireuo_skills_id_fk" FOREIGN KEY ("skill_id") REFERENCES "public"."hireuo_skills"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hireuo_messages" ADD CONSTRAINT "hireuo_messages_application_id_hireuo_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."hireuo_applications"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hireuo_messages" ADD CONSTRAINT "hireuo_messages_sender_account_id_hireuo_accounts_id_fk" FOREIGN KEY ("sender_account_id") REFERENCES "public"."hireuo_accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hireuo_messages" ADD CONSTRAINT "hireuo_messages_recipient_account_id_hireuo_accounts_id_fk" FOREIGN KEY ("recipient_account_id") REFERENCES "public"."hireuo_accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hireuo_professions" ADD CONSTRAINT "hireuo_professions_industry_id_hireuo_industries_id_fk" FOREIGN KEY ("industry_id") REFERENCES "public"."hireuo_industries"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hireuo_states" ADD CONSTRAINT "hireuo_states_country_id_hireuo_countries_id_fk" FOREIGN KEY ("country_id") REFERENCES "public"."hireuo_countries"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "hireuo_cities_state_slug_uidx" ON "hireuo_cities" USING btree ("state_id","slug") WHERE "hireuo_cities"."state_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "hireuo_cities_country_slug_uidx" ON "hireuo_cities" USING btree ("country_id","slug") WHERE "hireuo_cities"."state_id" IS NULL;--> statement-breakpoint
CREATE INDEX "hireuo_cities_country_active_order_idx" ON "hireuo_cities" USING btree ("country_id","is_active","display_order");--> statement-breakpoint
CREATE INDEX "hireuo_cities_state_active_order_idx" ON "hireuo_cities" USING btree ("state_id","is_active","display_order");--> statement-breakpoint
CREATE INDEX "hireuo_countries_active_order_idx" ON "hireuo_countries" USING btree ("is_active","display_order");--> statement-breakpoint
CREATE INDEX "hireuo_industries_active_order_idx" ON "hireuo_industries" USING btree ("is_active","display_order");--> statement-breakpoint
CREATE INDEX "hireuo_interviews_application_starts_idx" ON "hireuo_interviews" USING btree ("application_id","starts_at");--> statement-breakpoint
CREATE INDEX "hireuo_interviews_status_starts_idx" ON "hireuo_interviews" USING btree ("status","starts_at");--> statement-breakpoint
CREATE UNIQUE INDEX "hireuo_job_industry_assignments_job_industry_uidx" ON "hireuo_job_industry_assignments" USING btree ("job_id","industry_id");--> statement-breakpoint
CREATE INDEX "hireuo_job_industry_assignments_industry_idx" ON "hireuo_job_industry_assignments" USING btree ("industry_id");--> statement-breakpoint
CREATE UNIQUE INDEX "hireuo_job_profession_assignments_job_profession_uidx" ON "hireuo_job_profession_assignments" USING btree ("job_id","profession_id");--> statement-breakpoint
CREATE INDEX "hireuo_job_profession_assignments_profession_idx" ON "hireuo_job_profession_assignments" USING btree ("profession_id");--> statement-breakpoint
CREATE UNIQUE INDEX "hireuo_job_provider_mappings_provider_external_uidx" ON "hireuo_job_provider_mappings" USING btree ("provider_id","external_job_id");--> statement-breakpoint
CREATE INDEX "hireuo_job_provider_mappings_hireuo_job_idx" ON "hireuo_job_provider_mappings" USING btree ("hireuo_job_id");--> statement-breakpoint
CREATE INDEX "hireuo_job_provider_mappings_sync_status_idx" ON "hireuo_job_provider_mappings" USING btree ("sync_status");--> statement-breakpoint
CREATE INDEX "hireuo_job_providers_active_idx" ON "hireuo_job_providers" USING btree ("is_active");--> statement-breakpoint
CREATE UNIQUE INDEX "hireuo_job_skills_job_skill_uidx" ON "hireuo_job_skills" USING btree ("job_id","skill_id");--> statement-breakpoint
CREATE INDEX "hireuo_job_skills_skill_idx" ON "hireuo_job_skills" USING btree ("skill_id");--> statement-breakpoint
CREATE INDEX "hireuo_messages_application_created_idx" ON "hireuo_messages" USING btree ("application_id","created_at");--> statement-breakpoint
CREATE INDEX "hireuo_messages_recipient_created_idx" ON "hireuo_messages" USING btree ("recipient_account_id","created_at");--> statement-breakpoint
CREATE INDEX "hireuo_messages_sender_created_idx" ON "hireuo_messages" USING btree ("sender_account_id","created_at");--> statement-breakpoint
CREATE INDEX "hireuo_professions_industry_active_order_idx" ON "hireuo_professions" USING btree ("industry_id","is_active","display_order");--> statement-breakpoint
CREATE INDEX "hireuo_professions_active_order_idx" ON "hireuo_professions" USING btree ("is_active","display_order");--> statement-breakpoint
CREATE INDEX "hireuo_skills_category_active_idx" ON "hireuo_skills" USING btree ("category","is_active");--> statement-breakpoint
CREATE UNIQUE INDEX "hireuo_states_country_slug_uidx" ON "hireuo_states" USING btree ("country_id","slug");--> statement-breakpoint
CREATE INDEX "hireuo_states_country_active_order_idx" ON "hireuo_states" USING btree ("country_id","is_active","display_order");--> statement-breakpoint
ALTER TABLE "hireuo_jobs" ADD CONSTRAINT "hireuo_jobs_country_id_hireuo_countries_id_fk" FOREIGN KEY ("country_id") REFERENCES "public"."hireuo_countries"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hireuo_jobs" ADD CONSTRAINT "hireuo_jobs_state_id_hireuo_states_id_fk" FOREIGN KEY ("state_id") REFERENCES "public"."hireuo_states"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hireuo_jobs" ADD CONSTRAINT "hireuo_jobs_city_id_hireuo_cities_id_fk" FOREIGN KEY ("city_id") REFERENCES "public"."hireuo_cities"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hireuo_jobs" ADD CONSTRAINT "hireuo_jobs_provider_id_hireuo_job_providers_id_fk" FOREIGN KEY ("provider_id") REFERENCES "public"."hireuo_job_providers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "hireuo_jobs_expires_at_idx" ON "hireuo_jobs" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "hireuo_jobs_country_idx" ON "hireuo_jobs" USING btree ("country_id");--> statement-breakpoint
CREATE INDEX "hireuo_jobs_state_idx" ON "hireuo_jobs" USING btree ("state_id");--> statement-breakpoint
CREATE INDEX "hireuo_jobs_city_idx" ON "hireuo_jobs" USING btree ("city_id");--> statement-breakpoint
CREATE INDEX "hireuo_jobs_provider_idx" ON "hireuo_jobs" USING btree ("provider_id");--> statement-breakpoint
CREATE INDEX "hireuo_jobs_workplace_type_idx" ON "hireuo_jobs" USING btree ("workplace_type");