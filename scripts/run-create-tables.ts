import { neon } from "@neondatabase/serverless";
import { config } from "dotenv";
import { readFileSync } from "fs";

config({ path: ".env.local" });

const sql = neon(process.env.DATABASE_URL!);
const migration = readFileSync("drizzle/0009_parallel_randall.sql", "utf-8");
const statements = migration.split("--> statement-breakpoint").filter(s => s.trim());

async function runCreateTables() {
  for (let i = 0; i < statements.length; i++) {
    const clean = statements[i].trim();
    if (!clean) continue;
    if (clean.startsWith("CREATE TABLE") && (
      clean.includes("hireuo_countries") || 
      clean.includes("hireuo_states") || 
      clean.includes("hireuo_cities") || 
      clean.includes("hireuo_industries") || 
      clean.includes("hireuo_professions") || 
      clean.includes("hireuo_skills") || 
      clean.includes("hireuo_job_providers") || 
      clean.includes("hireuo_job_provider_mappings") || 
      clean.includes("hireuo_job_skills") || 
      clean.includes("hireuo_job_industry_assignments") || 
      clean.includes("hireuo_job_profession_assignments")
    )) {
      console.log(`\n--- Statement ${i} ---`);
      console.log(clean.substring(0, 200) + "...");
      try {
        await sql.unsafe(clean);
        console.log("✓ SUCCESS");
      } catch (e: any) {
        console.log("✗ ERROR:", e.message);
      }
    }
  }
  console.log("\nDone CREATE TABLE");
}

runCreateTables().catch(console.error);