import { neon } from "@neondatabase/serverless";
import { config } from "dotenv";

config({ path: ".env.local" });

const sql = neon(process.env.DATABASE_URL!);

async function verify() {
  const result = await sql`SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name LIKE 'hireuo_%' ORDER BY table_name`;
  console.log(result.map(r => r.table_name).join('\n'));
}

verify().catch(console.error);