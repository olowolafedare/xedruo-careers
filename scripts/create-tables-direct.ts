import { neon } from "@neondatabase/serverless";
import { config } from "dotenv";

config({ path: ".env.local" });

const sql = neon(process.env.DATABASE_URL!);

async function createTables() {
  // Create countries table
  console.log("Creating hireuo_countries...");
  await sql`CREATE TABLE IF NOT EXISTS hireuo_countries (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    slug text NOT NULL UNIQUE,
    code text NOT NULL UNIQUE,
    code3 text UNIQUE,
    currency_code text NOT NULL,
    currency_symbol text NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    display_order integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
  )`;
  console.log("✓ hireuo_countries");
  
  // Create states table
  console.log("Creating hireuo_states...");
  await sql`CREATE TABLE IF NOT EXISTS hireuo_states (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
    country_id uuid NOT NULL REFERENCES hireuo_countries(id) ON DELETE CASCADE,
    name text NOT NULL,
    slug text NOT NULL,
    code text,
    is_active boolean DEFAULT true NOT NULL,
    display_order integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    UNIQUE (country_id, slug)
  )`;
  console.log("✓ hireuo_states");
  
  // Create cities table
  console.log("Creating hireuo_cities...");
  await sql`CREATE TABLE IF NOT EXISTS hireuo_cities (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
    state_id uuid REFERENCES hireuo_states(id) ON DELETE CASCADE,
    country_id uuid NOT NULL REFERENCES hireuo_countries(id) ON DELETE CASCADE,
    name text NOT NULL,
    slug text NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    display_order integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
  )`;
  console.log("✓ hireuo_cities");
  
  // Create partial unique indexes for cities
  await sql`CREATE UNIQUE INDEX IF NOT EXISTS hireuo_cities_state_slug_uidx ON hireuo_cities (state_id, slug) WHERE state_id IS NOT NULL`;
  await sql`CREATE UNIQUE INDEX IF NOT EXISTS hireuo_cities_country_slug_uidx ON hireuo_cities (country_id, slug) WHERE state_id IS NULL`;
  console.log("✓ hireuo_cities indexes");
  
  // Create industries table
  console.log("Creating hireuo_industries...");
  await sql`CREATE TABLE IF NOT EXISTS hireuo_industries (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL UNIQUE,
    slug text NOT NULL UNIQUE,
    description text,
    is_active boolean DEFAULT true NOT NULL,
    display_order integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
  )`;
  console.log("✓ hireuo_industries");
  
  // Create professions table
  console.log("Creating hireuo_professions...");
  await sql`CREATE TABLE IF NOT EXISTS hireuo_professions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
    industry_id uuid REFERENCES hireuo_industries(id) ON DELETE SET NULL,
    name text NOT NULL,
    slug text NOT NULL UNIQUE,
    description text,
    is_active boolean DEFAULT true NOT NULL,
    display_order integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
  )`;
  console.log("✓ hireuo_professions");
  
  // Create skills table
  console.log("Creating hireuo_skills...");
  await sql`CREATE TABLE IF NOT EXISTS hireuo_skills (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL UNIQUE,
    slug text NOT NULL UNIQUE,
    category text,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
  )`;
  console.log("✓ hireuo_skills");
  
  // Create job_providers table
  console.log("Creating hireuo_job_providers...");
  await sql`CREATE TABLE IF NOT EXISTS hireuo_job_providers (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL UNIQUE,
    slug text NOT NULL UNIQUE,
    base_url text,
    api_endpoint text,
    auth_config jsonb,
    is_active boolean DEFAULT true NOT NULL,
    sync_frequency_hours integer DEFAULT 24 NOT NULL,
    last_synced_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
  )`;
  console.log("✓ hireuo_job_providers");
  
  // Create job_provider_mappings table
  console.log("Creating hireuo_job_provider_mappings...");
  await sql`CREATE TABLE IF NOT EXISTS hireuo_job_provider_mappings (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
    provider_id uuid NOT NULL REFERENCES hireuo_job_providers(id) ON DELETE CASCADE,
    external_job_id text NOT NULL,
    external_job_url text,
    application_url text,
    hireuo_job_id uuid REFERENCES hireuo_jobs(id) ON DELETE SET NULL,
    raw_payload jsonb,
    sync_status text DEFAULT 'pending' NOT NULL,
    last_synced_at timestamp with time zone,
    error_message text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    UNIQUE (provider_id, external_job_id)
  )`;
  console.log("✓ hireuo_job_provider_mappings");
  
  // Create job_skills table
  console.log("Creating hireuo_job_skills...");
  await sql`CREATE TABLE IF NOT EXISTS hireuo_job_skills (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
    job_id uuid NOT NULL REFERENCES hireuo_jobs(id) ON DELETE CASCADE,
    skill_id uuid NOT NULL REFERENCES hireuo_skills(id) ON DELETE CASCADE,
    is_required boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    UNIQUE (job_id, skill_id)
  )`;
  console.log("✓ hireuo_job_skills");
  
  // Create job_industry_assignments table
  console.log("Creating hireuo_job_industry_assignments...");
  await sql`CREATE TABLE IF NOT EXISTS hireuo_job_industry_assignments (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
    job_id uuid NOT NULL REFERENCES hireuo_jobs(id) ON DELETE CASCADE,
    industry_id uuid NOT NULL REFERENCES hireuo_industries(id) ON DELETE CASCADE,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    UNIQUE (job_id, industry_id)
  )`;
  console.log("✓ hireuo_job_industry_assignments");
  
  // Create job_profession_assignments table
  console.log("Creating hireuo_job_profession_assignments...");
  await sql`CREATE TABLE IF NOT EXISTS hireuo_job_profession_assignments (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
    job_id uuid NOT NULL REFERENCES hireuo_jobs(id) ON DELETE CASCADE,
    profession_id uuid NOT NULL REFERENCES hireuo_professions(id) ON DELETE CASCADE,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    UNIQUE (job_id, profession_id)
  )`;
  console.log("✓ hireuo_job_profession_assignments");
  
  console.log("\nAll tables created!");
}

createTables().catch(console.error);