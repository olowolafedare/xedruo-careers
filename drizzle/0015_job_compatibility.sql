-- Create hireuo_job_compatibility table for cached Xedrion AI job-candidate compatibility scores.
CREATE TABLE IF NOT EXISTS hireuo_job_compatibility (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES hireuo_accounts(id) ON DELETE CASCADE,
  job_id UUID NOT NULL REFERENCES hireuo_jobs(id) ON DELETE CASCADE,
  overall_score INTEGER NOT NULL CHECK (overall_score BETWEEN 0 AND 100),
  confidence INTEGER CHECK (confidence IS NULL OR confidence BETWEEN 0 AND 100),
  matched_skills JSONB DEFAULT '[]'::jsonb,
  missing_skills JSONB DEFAULT '[]'::jsonb,
  score_breakdown JSONB NOT NULL DEFAULT '{}'::jsonb,
  explanation TEXT,
  schema_version TEXT NOT NULL,
  provider TEXT,
  model TEXT,
  computed_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMP WITH TIME ZONE NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS hireuo_job_compatibility_account_job_uidx ON hireuo_job_compatibility(account_id, job_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS hireuo_job_compatibility_job_idx ON hireuo_job_compatibility(job_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS hireuo_job_compatibility_expires_at_idx ON hireuo_job_compatibility(expires_at);
