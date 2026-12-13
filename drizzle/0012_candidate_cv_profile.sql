CREATE TABLE "hireuo_candidate_awards" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"profile_id" uuid NOT NULL,
	"name" text NOT NULL,
	"issuer" text,
	"date" text,
	"description" text,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"source_document_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hireuo_candidate_awards_name_not_blank" CHECK (length(trim("hireuo_candidate_awards"."name")) > 0)
);
--> statement-breakpoint
CREATE TABLE "hireuo_candidate_certifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"profile_id" uuid NOT NULL,
	"name" text NOT NULL,
	"issuer" text,
	"issue_date" text,
	"expiration_date" text,
	"credential_id" text,
	"credential_url" text,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"source_document_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hireuo_candidate_certifications_name_not_blank" CHECK (length(trim("hireuo_candidate_certifications"."name")) > 0)
);
--> statement-breakpoint
CREATE TABLE "hireuo_candidate_education" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"profile_id" uuid NOT NULL,
	"institution" text NOT NULL,
	"degree" text,
	"qualification" text,
	"field_of_study" text,
	"start_date" text,
	"end_date" text,
	"grade" text,
	"achievements" text,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"source_document_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hireuo_candidate_education_institution_not_blank" CHECK (length(trim("hireuo_candidate_education"."institution")) > 0)
);
--> statement-breakpoint
CREATE TABLE "hireuo_candidate_languages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"profile_id" uuid NOT NULL,
	"name" text NOT NULL,
	"proficiency" text,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"source_document_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hireuo_candidate_languages_name_not_blank" CHECK (length(trim("hireuo_candidate_languages"."name")) > 0)
);
--> statement-breakpoint
CREATE TABLE "hireuo_candidate_professional_activities" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"profile_id" uuid NOT NULL,
	"kind" text DEFAULT 'other' NOT NULL,
	"title" text NOT NULL,
	"organization" text,
	"date" text,
	"description" text,
	"url" text,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"source_document_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hireuo_candidate_professional_activities_title_not_blank" CHECK (length(trim("hireuo_candidate_professional_activities"."title")) > 0)
);
--> statement-breakpoint
CREATE TABLE "hireuo_candidate_projects" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"profile_id" uuid NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"role" text,
	"technologies" text,
	"start_date" text,
	"end_date" text,
	"url" text,
	"github_url" text,
	"achievements" text,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"source_document_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hireuo_candidate_projects_name_not_blank" CHECK (length(trim("hireuo_candidate_projects"."name")) > 0)
);
--> statement-breakpoint
CREATE TABLE "hireuo_candidate_skills" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"profile_id" uuid NOT NULL,
	"name" text NOT NULL,
	"category" text,
	"proficiency" text,
	"evidence" text,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"source_document_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hireuo_candidate_skills_name_not_blank" CHECK (length(trim("hireuo_candidate_skills"."name")) > 0)
);
--> statement-breakpoint
CREATE TABLE "hireuo_candidate_work_experiences" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"profile_id" uuid NOT NULL,
	"company" text NOT NULL,
	"title" text,
	"employment_type" text,
	"location" text,
	"start_date" text,
	"end_date" text,
	"is_current" boolean DEFAULT false NOT NULL,
	"responsibilities" text,
	"achievements" text,
	"technologies" text,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"source_document_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hireuo_candidate_work_experiences_company_not_blank" CHECK (length(trim("hireuo_candidate_work_experiences"."company")) > 0)
);
--> statement-breakpoint
ALTER TABLE "hireuo_candidate_documents" ADD COLUMN "ai_status" text DEFAULT 'uploaded' NOT NULL;--> statement-breakpoint
ALTER TABLE "hireuo_candidate_documents" ADD COLUMN "ai_error" text;--> statement-breakpoint
ALTER TABLE "hireuo_candidate_documents" ADD COLUMN "ai_conversation_id" uuid;--> statement-breakpoint
ALTER TABLE "hireuo_candidate_documents" ADD COLUMN "ai_processed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "hireuo_candidate_profiles" ADD COLUMN "headline" text;--> statement-breakpoint
ALTER TABLE "hireuo_candidate_profiles" ADD COLUMN "summary" text;--> statement-breakpoint
ALTER TABLE "hireuo_candidate_profiles" ADD COLUMN "contact_email" text;--> statement-breakpoint
ALTER TABLE "hireuo_candidate_profiles" ADD COLUMN "city" text;--> statement-breakpoint
ALTER TABLE "hireuo_candidate_profiles" ADD COLUMN "linkedin_url" text;--> statement-breakpoint
ALTER TABLE "hireuo_candidate_profiles" ADD COLUMN "github_url" text;--> statement-breakpoint
ALTER TABLE "hireuo_candidate_profiles" ADD COLUMN "portfolio_url" text;--> statement-breakpoint
ALTER TABLE "hireuo_candidate_profiles" ADD COLUMN "website_url" text;--> statement-breakpoint
ALTER TABLE "hireuo_candidate_awards" ADD CONSTRAINT "hireuo_candidate_awards_profile_id_hireuo_candidate_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."hireuo_candidate_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hireuo_candidate_awards" ADD CONSTRAINT "hireuo_candidate_awards_source_document_id_hireuo_candidate_documents_id_fk" FOREIGN KEY ("source_document_id") REFERENCES "public"."hireuo_candidate_documents"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hireuo_candidate_certifications" ADD CONSTRAINT "hireuo_candidate_certifications_profile_id_hireuo_candidate_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."hireuo_candidate_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hireuo_candidate_certifications" ADD CONSTRAINT "hireuo_candidate_certifications_source_document_id_hireuo_candidate_documents_id_fk" FOREIGN KEY ("source_document_id") REFERENCES "public"."hireuo_candidate_documents"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hireuo_candidate_education" ADD CONSTRAINT "hireuo_candidate_education_profile_id_hireuo_candidate_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."hireuo_candidate_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hireuo_candidate_education" ADD CONSTRAINT "hireuo_candidate_education_source_document_id_hireuo_candidate_documents_id_fk" FOREIGN KEY ("source_document_id") REFERENCES "public"."hireuo_candidate_documents"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hireuo_candidate_languages" ADD CONSTRAINT "hireuo_candidate_languages_profile_id_hireuo_candidate_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."hireuo_candidate_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hireuo_candidate_languages" ADD CONSTRAINT "hireuo_candidate_languages_source_document_id_hireuo_candidate_documents_id_fk" FOREIGN KEY ("source_document_id") REFERENCES "public"."hireuo_candidate_documents"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hireuo_candidate_professional_activities" ADD CONSTRAINT "hireuo_candidate_professional_activities_profile_id_hireuo_candidate_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."hireuo_candidate_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hireuo_candidate_professional_activities" ADD CONSTRAINT "hireuo_candidate_professional_activities_source_document_id_hireuo_candidate_documents_id_fk" FOREIGN KEY ("source_document_id") REFERENCES "public"."hireuo_candidate_documents"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hireuo_candidate_projects" ADD CONSTRAINT "hireuo_candidate_projects_profile_id_hireuo_candidate_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."hireuo_candidate_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hireuo_candidate_projects" ADD CONSTRAINT "hireuo_candidate_projects_source_document_id_hireuo_candidate_documents_id_fk" FOREIGN KEY ("source_document_id") REFERENCES "public"."hireuo_candidate_documents"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hireuo_candidate_skills" ADD CONSTRAINT "hireuo_candidate_skills_profile_id_hireuo_candidate_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."hireuo_candidate_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hireuo_candidate_skills" ADD CONSTRAINT "hireuo_candidate_skills_source_document_id_hireuo_candidate_documents_id_fk" FOREIGN KEY ("source_document_id") REFERENCES "public"."hireuo_candidate_documents"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hireuo_candidate_work_experiences" ADD CONSTRAINT "hireuo_candidate_work_experiences_profile_id_hireuo_candidate_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."hireuo_candidate_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hireuo_candidate_work_experiences" ADD CONSTRAINT "hireuo_candidate_work_experiences_source_document_id_hireuo_candidate_documents_id_fk" FOREIGN KEY ("source_document_id") REFERENCES "public"."hireuo_candidate_documents"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "hireuo_candidate_awards_profile_idx" ON "hireuo_candidate_awards" USING btree ("profile_id","sort_order");--> statement-breakpoint
CREATE UNIQUE INDEX "hireuo_candidate_awards_dedupe_uidx" ON "hireuo_candidate_awards" USING btree ("profile_id",lower("name"),coalesce("date", ''));--> statement-breakpoint
CREATE INDEX "hireuo_candidate_certifications_profile_idx" ON "hireuo_candidate_certifications" USING btree ("profile_id","sort_order");--> statement-breakpoint
CREATE UNIQUE INDEX "hireuo_candidate_certifications_dedupe_uidx" ON "hireuo_candidate_certifications" USING btree ("profile_id",lower("name"),lower(coalesce("issuer", '')));--> statement-breakpoint
CREATE INDEX "hireuo_candidate_education_profile_idx" ON "hireuo_candidate_education" USING btree ("profile_id","sort_order");--> statement-breakpoint
CREATE UNIQUE INDEX "hireuo_candidate_education_dedupe_uidx" ON "hireuo_candidate_education" USING btree ("profile_id",lower("institution"),lower(coalesce("degree", '')),coalesce("start_date", ''));--> statement-breakpoint
CREATE INDEX "hireuo_candidate_languages_profile_idx" ON "hireuo_candidate_languages" USING btree ("profile_id","sort_order");--> statement-breakpoint
CREATE UNIQUE INDEX "hireuo_candidate_languages_dedupe_uidx" ON "hireuo_candidate_languages" USING btree ("profile_id",lower("name"));--> statement-breakpoint
CREATE INDEX "hireuo_candidate_professional_activities_profile_idx" ON "hireuo_candidate_professional_activities" USING btree ("profile_id","sort_order");--> statement-breakpoint
CREATE UNIQUE INDEX "hireuo_candidate_professional_activities_dedupe_uidx" ON "hireuo_candidate_professional_activities" USING btree ("profile_id",lower("kind"),lower("title"));--> statement-breakpoint
CREATE INDEX "hireuo_candidate_projects_profile_idx" ON "hireuo_candidate_projects" USING btree ("profile_id","sort_order");--> statement-breakpoint
CREATE UNIQUE INDEX "hireuo_candidate_projects_dedupe_uidx" ON "hireuo_candidate_projects" USING btree ("profile_id",lower("name"),coalesce("start_date", ''));--> statement-breakpoint
CREATE INDEX "hireuo_candidate_skills_profile_idx" ON "hireuo_candidate_skills" USING btree ("profile_id","sort_order");--> statement-breakpoint
CREATE UNIQUE INDEX "hireuo_candidate_skills_dedupe_uidx" ON "hireuo_candidate_skills" USING btree ("profile_id",lower("name"),lower(coalesce("category", '')));--> statement-breakpoint
CREATE INDEX "hireuo_candidate_work_experiences_profile_idx" ON "hireuo_candidate_work_experiences" USING btree ("profile_id","sort_order");--> statement-breakpoint
CREATE UNIQUE INDEX "hireuo_candidate_work_experiences_dedupe_uidx" ON "hireuo_candidate_work_experiences" USING btree ("profile_id",lower("company"),lower(coalesce("title", '')),coalesce("start_date", ''));