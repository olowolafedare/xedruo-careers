import { neon } from "@neondatabase/serverless";
import { config } from "dotenv";

config({ path: ".env.local" });

const sql = neon(process.env.DATABASE_URL!);

async function verify() {
  const countries = await sql`SELECT code, name FROM hireuo_countries ORDER BY display_order`;
  console.log("Countries:", countries.length);
  countries.forEach(c => console.log(`  ${c.code}: ${c.name}`));
  
  const states = await sql`SELECT c.code as country, s.name FROM hireuo_states s JOIN hireuo_countries c ON s.country_id = c.id ORDER BY c.display_order, s.display_order`;
  console.log("States:", states.length);
  
  const cities = await sql`SELECT c.code as country, s.name as state, ci.name FROM hireuo_cities ci JOIN hireuo_countries c ON ci.country_id = c.id LEFT JOIN hireuo_states s ON ci.state_id = s.id ORDER BY c.display_order, s.display_order, ci.display_order`;
  console.log("Cities:", cities.length);
}

verify().catch(console.error);