import { neon } from "@neondatabase/serverless";
import { config } from "dotenv";

config({ path: ".env.local" });

const sql = neon(process.env.DATABASE_URL!);

async function check() {
  const result = await sql`
    SELECT tablename FROM pg_catalog.pg_tables 
    WHERE schemaname = 'public' 
    AND tablename LIKE 'hireuo_%' 
    ORDER BY tablename
  `;
  console.log("Tables in pg_catalog:");
  console.log(result.map(r => r.tablename).join("\n"));
}

check().catch(console.error);