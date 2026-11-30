import { neon } from "@neondatabase/serverless";
import { config } from "dotenv";

config({ path: ".env.local" });

const sql = neon(process.env.DATABASE_URL!);

async function verify() {
  const industries = await sql`SELECT count(*) as c FROM hireuo_industries`;
  const professions = await sql`SELECT count(*) as c FROM hireuo_professions`;
  const skills = await sql`SELECT count(*) as c FROM hireuo_skills`;
  console.log("Industries:", industries[0].c);
  console.log("Professions:", professions[0].c);
  console.log("Skills:", skills[0].c);
}

verify().catch(console.error);