import { neon } from "@neondatabase/serverless";
import { config } from "dotenv";

config({ path: ".env.local" });

const sql = neon(process.env.DATABASE_URL!);

async function addJobColumns() {
  console.log("Adding columns to hireuo_jobs table...");

  await sql`ALTER TABLE hireuo_jobs ADD COLUMN IF NOT EXISTS country_id uuid REFERENCES hireuo_countries(id) ON DELETE SET NULL`;
  console.log("✓ country_id");
  
  await sql`ALTER TABLE hireuo_jobs ADD COLUMN IF NOT EXISTS state_id uuid REFERENCES hireuo_states(id) ON DELETE SET NULL`;
  console.log("✓ state_id");
  
  await sql`ALTER TABLE hireuo_jobs ADD COLUMN IF NOT EXISTS city_id uuid REFERENCES hireuo_cities(id) ON DELETE SET NULL`;
  console.log("✓ city_id");
  

  await sql`ALTER TABLE hireuo_jobs ADD COLUMN IF NOT EXISTS provider_id uuid REFERENCES hireuo_job_providers(id) ON DELETE SET NULL`;
  console.log("✓ provider_id");
  
  await sql`ALTER TABLE hireuo_jobs ADD COLUMN IF NOT EXISTS external_job_id text`;
  console.log("✓ external_job_id");
  
  await sql`ALTER TABLE hireuo_jobs ADD COLUMN IF NOT EXISTS original_job_url text`;
  console.log("✓ original_job_url");
  
  await sql`ALTER TABLE hireuo_jobs ADD COLUMN IF NOT EXISTS application_url text`;
  console.log("✓ application_url");
  
  await sql`ALTER TABLE hireuo_jobs ADD COLUMN IF NOT EXISTS original_published_at timestamp with time zone`;
  console.log("✓ original_published_at");
  
  await sql`ALTER TABLE hireuo_jobs ADD COLUMN IF NOT EXISTS last_synced_at timestamp with time zone`;
  console.log("✓ last_synced_at");
  

  await sql`ALTER TABLE hireuo_jobs ADD COLUMN IF NOT EXISTS remote_eligible_countries jsonb`;
  console.log("✓ remote_eligible_countries");
  

  await sql`ALTER TABLE hireuo_jobs ADD COLUMN IF NOT EXISTS meta_title text`;
  console.log("✓ meta_title");
  
  await sql`ALTER TABLE hireuo_jobs ADD COLUMN IF NOT EXISTS meta_description text`;
  console.log("✓ meta_description");
  

  await sql`CREATE INDEX IF NOT EXISTS hireuo_jobs_country_idx ON hireuo_jobs (country_id)`;
  await sql`CREATE INDEX IF NOT EXISTS hireuo_jobs_state_idx ON hireuo_jobs (state_id)`;
  await sql`CREATE INDEX IF NOT EXISTS hireuo_jobs_city_idx ON hireuo_jobs (city_id)`;
  await sql`CREATE INDEX IF NOT EXISTS hireuo_jobs_provider_idx ON hireuo_jobs (provider_id)`;
  await sql`CREATE INDEX IF NOT EXISTS hireuo_jobs_workplace_type_idx ON hireuo_jobs (workplace_type)`;
  console.log("✓ Indexes created");
  
  console.log("Done");
}

addJobColumns().catch(console.error);