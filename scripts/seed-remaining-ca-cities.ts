import { neon } from "@neondatabase/serverless";
import { config } from "dotenv";

config({ path: ".env.local" });

const sql = neon(process.env.DATABASE_URL!);

async function seedRemainingCanadaCities() {
  // Get country IDs
  const countryRows = await sql`SELECT id, code FROM hireuo_countries WHERE code IN ('NG', 'GB', 'CA')`;
  const countryMap = Object.fromEntries(countryRows.map((r: any) => [r.code, r.id]));

  // Get state IDs
  const stateRows = await sql`SELECT id, slug, country_id FROM hireuo_states WHERE country_id IN (${countryMap.NG}, ${countryMap.GB}, ${countryMap.CA})`;
  const stateMap = Object.fromEntries(stateRows.map((r: any) => [`${r.country_id}:${r.slug}`, r.id]));

  // Canada Cities (remaining)
  const caCities: Record<string, Array<{ name: string; slug: string; displayOrder: number }>> = {
    ontario: [
      { name: "London", slug: "london", displayOrder: 6 },
      { name: "Markham", slug: "markham", displayOrder: 7 },
      { name: "Vaughan", slug: "vaughan", displayOrder: 8 },
      { name: "Kitchener", slug: "kitchener", displayOrder: 9 },
      { name: "Windsor", slug: "windsor", displayOrder: 10 },
    ],
    "british-columbia": [
      { name: "Vancouver", slug: "vancouver", displayOrder: 1 },
      { name: "Surrey", slug: "surrey", displayOrder: 2 },
      { name: "Burnaby", slug: "burnaby", displayOrder: 3 },
      { name: "Richmond", slug: "richmond", displayOrder: 4 },
      { name: "Abbotsford", slug: "abbotsford", displayOrder: 5 },
      { name: "Coquitlam", slug: "coquitlam", displayOrder: 6 },
    ],
    quebec: [
      { name: "Montreal", slug: "montreal", displayOrder: 1 },
      { name: "Quebec City", slug: "quebec-city", displayOrder: 2 },
      { name: "Laval", slug: "laval", displayOrder: 3 },
      { name: "Gatineau", slug: "gatineau", displayOrder: 4 },
      { name: "Longueuil", slug: "longueuil", displayOrder: 5 },
    ],
    alberta: [
      { name: "Calgary", slug: "calgary", displayOrder: 1 },
      { name: "Edmonton", slug: "edmonton", displayOrder: 2 },
      { name: "Red Deer", slug: "red-deer", displayOrder: 3 },
      { name: "Lethbridge", slug: "lethbridge", displayOrder: 4 },
    ],
    manitoba: [
      { name: "Winnipeg", slug: "winnipeg", displayOrder: 1 },
      { name: "Brandon", slug: "brandon", displayOrder: 2 },
    ],
    saskatchewan: [
      { name: "Saskatoon", slug: "saskatoon", displayOrder: 1 },
      { name: "Regina", slug: "regina", displayOrder: 2 },
    ],
    "nova-scotia": [
      { name: "Halifax", slug: "halifax", displayOrder: 1 },
    ],
    "new-brunswick": [
      { name: "Moncton", slug: "moncton", displayOrder: 1 },
      { name: "Saint John", slug: "saint-john", displayOrder: 2 },
      { name: "Fredericton", slug: "fredericton", displayOrder: 3 },
    ],
    "newfoundland-and-labrador": [
      { name: "St. John's", slug: "st-johns", displayOrder: 1 },
    ],
    "prince-edward-island": [
      { name: "Charlottetown", slug: "charlottetown", displayOrder: 1 },
    ],
  };

  for (const [stateSlug, cities] of Object.entries(caCities)) {
    const stateId = stateMap[`${countryMap.CA}:${stateSlug}`];
    if (!stateId) continue;
    for (const c of cities) {
      await sql`
        INSERT INTO hireuo_cities (state_id, country_id, name, slug, display_order)
        VALUES (${stateId}, ${countryMap.CA}, ${c.name}, ${c.slug}, ${c.displayOrder})
        ON CONFLICT (state_id, slug) DO UPDATE SET
          name = EXCLUDED.name,
          display_order = EXCLUDED.display_order,
          updated_at = now()
      `;
      console.log(`  ✓ City: ${c.name} (${stateSlug}, Canada)`);
    }
  }

  console.log("\n✅ Remaining Canada cities seeded!");
}

seedRemainingCanadaCities().catch(console.error);