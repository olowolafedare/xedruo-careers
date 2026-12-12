CREATE TYPE "public"."hireuo_ai_conversation_kind" AS ENUM('chat', 'profile_extract', 'profile_improve', 'application_draft', 'interview_prep', 'job_description', 'applicant_insights', 'interview_questions');--> statement-breakpoint
CREATE TYPE "public"."hireuo_ai_message_role" AS ENUM('user', 'assistant');--> statement-breakpoint
CREATE TABLE "hireuo_ai_conversations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"kind" "hireuo_ai_conversation_kind" DEFAULT 'chat' NOT NULL,
	"title" text,
	"job_id" uuid,
	"application_id" uuid,
	"context" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "hireuo_ai_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conversation_id" uuid NOT NULL,
	"role" "hireuo_ai_message_role" NOT NULL,
	"content" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hireuo_ai_messages_content_not_blank" CHECK (length(trim("hireuo_ai_messages"."content")) > 0)
);
--> statement-breakpoint
CREATE TABLE "hireuo_ai_usage_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"conversation_id" uuid,
	"kind" "hireuo_ai_conversation_kind" NOT NULL,
	"status" text DEFAULT 'ok' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hireuo_ai_usage_events_status_not_blank" CHECK (length(trim("hireuo_ai_usage_events"."status")) > 0)
);
--> statement-breakpoint
ALTER TABLE "hireuo_ai_conversations" ADD CONSTRAINT "hireuo_ai_conversations_account_id_hireuo_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."hireuo_accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hireuo_ai_conversations" ADD CONSTRAINT "hireuo_ai_conversations_job_id_hireuo_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."hireuo_jobs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hireuo_ai_conversations" ADD CONSTRAINT "hireuo_ai_conversations_application_id_hireuo_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."hireuo_applications"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hireuo_ai_messages" ADD CONSTRAINT "hireuo_ai_messages_conversation_id_hireuo_ai_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."hireuo_ai_conversations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hireuo_ai_usage_events" ADD CONSTRAINT "hireuo_ai_usage_events_account_id_hireuo_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."hireuo_accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hireuo_ai_usage_events" ADD CONSTRAINT "hireuo_ai_usage_events_conversation_id_hireuo_ai_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."hireuo_ai_conversations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "hireuo_ai_conversations_account_updated_idx" ON "hireuo_ai_conversations" USING btree ("account_id","updated_at");--> statement-breakpoint
CREATE INDEX "hireuo_ai_conversations_job_idx" ON "hireuo_ai_conversations" USING btree ("job_id");--> statement-breakpoint
CREATE INDEX "hireuo_ai_conversations_application_idx" ON "hireuo_ai_conversations" USING btree ("application_id");--> statement-breakpoint
CREATE INDEX "hireuo_ai_messages_conversation_created_idx" ON "hireuo_ai_messages" USING btree ("conversation_id","created_at");--> statement-breakpoint
CREATE INDEX "hireuo_ai_usage_events_account_created_idx" ON "hireuo_ai_usage_events" USING btree ("account_id","created_at");