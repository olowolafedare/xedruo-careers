import { neon } from "@neondatabase/serverless";
import { config } from "dotenv";

config({ path: ".env.local" });

const sql = neon(process.env.DATABASE_URL!);

async function seedLocations() {
  console.log("Seeding countries, states, and cities...");

  // Countries
  const countries = [
    {
      name: "Nigeria",
      slug: "nigeria",
      code: "NG",
      code3: "NGA",
      currencyCode: "NGN",
      currencySymbol: "₦",
      displayOrder: 1,
    },
    {
      name: "United Kingdom",
      slug: "united-kingdom",
      code: "GB",
      code3: "GBR",
      currencyCode: "GBP",
      currencySymbol: "£",
      displayOrder: 2,
    },
    {
      name: "Canada",
      slug: "canada",
      code: "CA",
      code3: "CAN",
      currencyCode: "CAD",
      currencySymbol: "C$",
      displayOrder: 3,
    },
  ];

  for (const c of countries) {
    await sql`
      INSERT INTO hireuo_countries (name, slug, code, code3, currency_code, currency_symbol, display_order)
      VALUES (${c.name}, ${c.slug}, ${c.code}, ${c.code3}, ${c.currencyCode}, ${c.currencySymbol}, ${c.displayOrder})
      ON CONFLICT (slug) DO UPDATE SET
        name = EXCLUDED.name,
        code = EXCLUDED.code,
        code3 = EXCLUDED.code3,
        currency_code = EXCLUDED.currency_code,
        currency_symbol = EXCLUDED.currency_symbol,
        display_order = EXCLUDED.display_order,
        updated_at = now()
    `;
    console.log(`  ✓ Country: ${c.name}`);
  }

  // Get country IDs
  const countryRows = await sql`SELECT id, code FROM hireuo_countries WHERE code IN ('NG', 'GB', 'CA')`;
  const countryMap = Object.fromEntries(countryRows.map((r: any) => [r.code, r.id]));

  // Nigeria States
  const ngStates = [
    { name: "Lagos", slug: "lagos", code: "LA", displayOrder: 1 },
    { name: "Federal Capital Territory", slug: "abuja", code: "FC", displayOrder: 2 },
    { name: "Rivers", slug: "rivers", code: "RI", displayOrder: 3 },
    { name: "Oyo", slug: "oyo", code: "OY", displayOrder: 4 },
    { name: "Kano", slug: "kano", code: "KN", displayOrder: 5 },
    { name: "Kaduna", slug: "kaduna", code: "KD", displayOrder: 6 },
    { name: "Delta", slug: "delta", code: "DE", displayOrder: 7 },
    { name: "Edo", slug: "edo", code: "ED", displayOrder: 8 },
    { name: "Ogun", slug: "ogun", code: "OG", displayOrder: 9 },
    { name: "Enugu", slug: "enugu", code: "EN", displayOrder: 10 },
  ];

  for (const s of ngStates) {
    await sql`
      INSERT INTO hireuo_states (country_id, name, slug, code, display_order)
      VALUES (${countryMap.NG}, ${s.name}, ${s.slug}, ${s.code}, ${s.displayOrder})
      ON CONFLICT (country_id, slug) DO UPDATE SET
        name = EXCLUDED.name,
        code = EXCLUDED.code,
        display_order = EXCLUDED.display_order,
        updated_at = now()
    `;
    console.log(`  ✓ State: ${s.name} (Nigeria)`);
  }

  // UK "States" (Countries/Regions)
  const gbStates = [
    { name: "England", slug: "england", code: "ENG", displayOrder: 1 },
    { name: "Scotland", slug: "scotland", code: "SCT", displayOrder: 2 },
    { name: "Wales", slug: "wales", code: "WLS", displayOrder: 3 },
    { name: "Northern Ireland", slug: "northern-ireland", code: "NIR", displayOrder: 4 },
  ];

  for (const s of gbStates) {
    await sql`
      INSERT INTO hireuo_states (country_id, name, slug, code, display_order)
      VALUES (${countryMap.GB}, ${s.name}, ${s.slug}, ${s.code}, ${s.displayOrder})
      ON CONFLICT (country_id, slug) DO UPDATE SET
        name = EXCLUDED.name,
        code = EXCLUDED.code,
        display_order = EXCLUDED.display_order,
        updated_at = now()
    `;
    console.log(`  ✓ Region: ${s.name} (UK)`);
  }

  // Canada Provinces
  const caStates = [
    { name: "Ontario", slug: "ontario", code: "ON", displayOrder: 1 },
    { name: "British Columbia", slug: "british-columbia", code: "BC", displayOrder: 2 },
    { name: "Quebec", slug: "quebec", code: "QC", displayOrder: 3 },
    { name: "Alberta", slug: "alberta", code: "AB", displayOrder: 4 },
    { name: "Manitoba", slug: "manitoba", code: "MB", displayOrder: 5 },
    { name: "Saskatchewan", slug: "saskatchewan", code: "SK", displayOrder: 6 },
    { name: "Nova Scotia", slug: "nova-scotia", code: "NS", displayOrder: 7 },
    { name: "New Brunswick", slug: "new-brunswick", code: "NB", displayOrder: 8 },
    { name: "Newfoundland and Labrador", slug: "newfoundland-and-labrador", code: "NL", displayOrder: 9 },
    { name: "Prince Edward Island", slug: "prince-edward-island", code: "PE", displayOrder: 10 },
  ];

  for (const s of caStates) {
    await sql`
      INSERT INTO hireuo_states (country_id, name, slug, code, display_order)
      VALUES (${countryMap.CA}, ${s.name}, ${s.slug}, ${s.code}, ${s.displayOrder})
      ON CONFLICT (country_id, slug) DO UPDATE SET
        name = EXCLUDED.name,
        code = EXCLUDED.code,
        display_order = EXCLUDED.display_order,
        updated_at = now()
    `;
    console.log(`  ✓ Province: ${s.name} (Canada)`);
  }

  // Get state IDs
  const stateRows = await sql`SELECT id, slug, country_id FROM hireuo_states WHERE country_id IN (${countryMap.NG}, ${countryMap.GB}, ${countryMap.CA})`;
  const stateMap = Object.fromEntries(stateRows.map((r: any) => [`${r.country_id}:${r.slug}`, r.id]));

  // Nigeria Cities
  const ngCities: Record<string, Array<{ name: string; slug: string; displayOrder: number }>> = {
    lagos: [
      { name: "Lagos", slug: "lagos", displayOrder: 1 },
      { name: "Ikeja", slug: "ikeja", displayOrder: 2 },
      { name: "Victoria Island", slug: "victoria-island", displayOrder: 3 },
      { name: "Lekki", slug: "lekki", displayOrder: 4 },
      { name: "Ikoyi", slug: "ikoyi", displayOrder: 5 },
      { name: "Surulere", slug: "surulere", displayOrder: 6 },
      { name: "Yaba", slug: "yaba", displayOrder: 7 },
    ],
    abuja: [
      { name: "Abuja", slug: "abuja", displayOrder: 1 },
      { name: "Garki", slug: "garki", displayOrder: 2 },
      { name: "Wuse", slug: "wuse", displayOrder: 3 },
      { name: "Maitama", slug: "maitama", displayOrder: 4 },
      { name: "Asokoro", slug: "asokoro", displayOrder: 5 },
    ],
    rivers: [
      { name: "Port Harcourt", slug: "port-harcourt", displayOrder: 1 },
      { name: "Obio-Akpor", slug: "obio-akpor", displayOrder: 2 },
    ],
    oyo: [
      { name: "Ibadan", slug: "ibadan", displayOrder: 1 },
      { name: "Oyo Town", slug: "oyo-town", displayOrder: 2 },
    ],
    kano: [
      { name: "Kano", slug: "kano", displayOrder: 1 },
    ],
    kaduna: [
      { name: "Kaduna", slug: "kaduna", displayOrder: 1 },
      { name: "Zaria", slug: "zaria", displayOrder: 2 },
    ],
    delta: [
      { name: "Warri", slug: "warri", displayOrder: 1 },
      { name: "Asaba", slug: "asaba", displayOrder: 2 },
      { name: "Sapele", slug: "sapele", displayOrder: 3 },
    ],
    edo: [
      { name: "Benin City", slug: "benin-city", displayOrder: 1 },
    ],
    ogun: [
      { name: "Abeokuta", slug: "abeokuta", displayOrder: 1 },
      { name: "Sagamu", slug: "sagamu", displayOrder: 2 },
    ],
    enugu: [
      { name: "Enugu", slug: "enugu", displayOrder: 1 },
      { name: "Nsukka", slug: "nsukka", displayOrder: 2 },
    ],
  };

  for (const [stateSlug, cities] of Object.entries(ngCities)) {
    const stateId = stateMap[`${countryMap.NG}:${stateSlug}`];
    if (!stateId) continue;
    for (const c of cities) {
      await sql`
        INSERT INTO hireuo_cities (state_id, country_id, name, slug, display_order)
        VALUES (${stateId}, ${countryMap.NG}, ${c.name}, ${c.slug}, ${c.displayOrder})
        ON CONFLICT (state_id, slug) DO UPDATE SET
          name = EXCLUDED.name,
          display_order = EXCLUDED.display_order,
          updated_at = now()
      `;
      console.log(`  ✓ City: ${c.name} (${stateSlug}, Nigeria)`);
    }
  }

  // UK Cities
  const gbCities: Record<string, Array<{ name: string; slug: string; displayOrder: number }>> = {
    england: [
      { name: "London", slug: "london", displayOrder: 1 },
      { name: "Manchester", slug: "manchester", displayOrder: 2 },
      { name: "Birmingham", slug: "birmingham", displayOrder: 3 },
      { name: "Leeds", slug: "leeds", displayOrder: 4 },
      { name: "Liverpool", slug: "liverpool", displayOrder: 5 },
      { name: "Bristol", slug: "bristol", displayOrder: 6 },
      { name: "Sheffield", slug: "sheffield", displayOrder: 7 },
      { name: "Newcastle", slug: "newcastle", displayOrder: 8 },
      { name: "Nottingham", slug: "nottingham", displayOrder: 9 },
      { name: "Leicester", slug: "leicester", displayOrder: 10 },
    ],
    scotland: [
      { name: "Glasgow", slug: "glasgow", displayOrder: 1 },
      { name: "Edinburgh", slug: "edinburgh", displayOrder: 2 },
      { name: "Aberdeen", slug: "aberdeen", displayOrder: 3 },
      { name: "Dundee", slug: "dundee", displayOrder: 4 },
    ],
    wales: [
      { name: "Cardiff", slug: "cardiff", displayOrder: 1 },
      { name: "Swansea", slug: "swansea", displayOrder: 2 },
      { name: "Newport", slug: "newport", displayOrder: 3 },
    ],
    "northern-ireland": [
      { name: "Belfast", slug: "belfast", displayOrder: 1 },
      { name: "Derry", slug: "derry", displayOrder: 2 },
    ],
  };

  for (const [stateSlug, cities] of Object.entries(gbCities)) {
    const stateId = stateMap[`${countryMap.GB}:${stateSlug}`];
    if (!stateId) continue;
    for (const c of cities) {
      await sql`
        INSERT INTO hireuo_cities (state_id, country_id, name, slug, display_order)
        VALUES (${stateId}, ${countryMap.GB}, ${c.name}, ${c.slug}, ${c.displayOrder})
        ON CONFLICT (state_id, slug) DO UPDATE SET
          name = EXCLUDED.name,
          display_order = EXCLUDED.display_order,
          updated_at = now()
      `;
      console.log(`  ✓ City: ${c.name} (${stateSlug}, UK)`);
    }
  }

  // Canada Cities
  const caCities: Record<string, Array<{ name: string; slug: string; displayOrder: number }>> = {
    ontario: [
      { name: "Toronto", slug: "toronto", displayOrder: 1 },
      { name: "Ottawa", slug: "ottawa", displayOrder: 2 },
      { name: "Mississauga", slug: "mississauga", displayOrder: 3 },
      { name: "Brampton", slug: "brampton", displayOrder: 4 },
      { name: "Hamilton", slug: "hamilton", displayOrder: 5 },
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

  console.log("\n✅ Location seeding complete!");
}

seedLocations().catch(console.error);