import { neon } from "@neondatabase/serverless";
import { config } from "dotenv";

config({ path: ".env.local" });

const sql = neon(process.env.DATABASE_URL!);

async function test() {
  console.log("Testing connection...");
  const result = await sql`SELECT 1 as test`;
  console.log("Result:", result);
  
  try {
    const result = await sql`SELECT * FROM hireuo_countries LIMIT 1`;
    console.log("countries table exists:", result.length);
  } catch (e: any) {
    console.log("countries table ERROR:", e.message);
  }
}

test().catch(console.error);