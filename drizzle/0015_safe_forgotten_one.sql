CREATE TABLE "hireuo_job_compatibility" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"job_id" uuid NOT NULL,
	"overall_score" integer NOT NULL,
	"confidence" integer,
	"matched_skills" jsonb,
	"missing_skills" jsonb,
	"score_breakdown" jsonb,
	"explanation" text,
	"schema_version" text NOT NULL,
	"provider" text,
	"model" text,
	"computed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "hireuo_job_compatibility_score_range" CHECK ("hireuo_job_compatibility"."overall_score" BETWEEN 0 AND 100),
	CONSTRAINT "hireuo_job_compatibility_confidence_range" CHECK ("hireuo_job_compatibility"."confidence" IS NULL OR "hireuo_job_compatibility"."confidence" BETWEEN 0 AND 100)
);
--> statement-breakpoint
ALTER TABLE "hireuo_job_compatibility" ADD CONSTRAINT "hireuo_job_compatibility_account_id_hireuo_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."hireuo_accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hireuo_job_compatibility" ADD CONSTRAINT "hireuo_job_compatibility_job_id_hireuo_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."hireuo_jobs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "hireuo_job_compatibility_account_job_uidx" ON "hireuo_job_compatibility" USING btree ("account_id","job_id");--> statement-breakpoint
CREATE INDEX "hireuo_job_compatibility_job_idx" ON "hireuo_job_compatibility" USING btree ("job_id");--> statement-breakpoint
CREATE INDEX "hireuo_job_compatibility_expires_at_idx" ON "hireuo_job_compatibility" USING btree ("expires_at");