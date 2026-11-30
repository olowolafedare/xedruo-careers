import { neon } from "@neondatabase/serverless";
import { config } from "dotenv";

config({ path: ".env.local" });

const sql = neon(process.env.DATABASE_URL!);

async function addConstraints() {
  // Add unique constraints for cities (needed for ON CONFLICT)
  console.log("Adding unique constraints...");
  
  await sql`ALTER TABLE hireuo_cities ADD CONSTRAINT hireuo_cities_state_slug_unique UNIQUE (state_id, slug)`;
  console.log("✓ hireuo_cities (state_id, slug) unique");
  
  await sql`ALTER TABLE hireuo_cities ADD CONSTRAINT hireuo_cities_country_slug_unique UNIQUE (country_id, slug)`;
  console.log("✓ hireuo_cities (country_id, slug) unique");
  
  // Drop the partial indexes since we now have full unique constraints
  await sql`DROP INDEX IF EXISTS hireuo_cities_state_slug_uidx`;
  await sql`DROP INDEX IF EXISTS hireuo_cities_country_slug_uidx`;
  console.log("✓ Dropped partial indexes");
  
  console.log("Done");
}

addConstraints().catch(console.error);