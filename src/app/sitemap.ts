import { getDb } from "@/src/lib/db";
import { jobs, countries, cities, industries, professions } from "@/src/lib/db/schema";
import { eq, desc, isNull, and } from "drizzle-orm";

const SITE_URL = "https://hireuo.xedruo.com";

export default async function sitemap() {
  const db = getDb();
  const urls: Array<{ url: string; lastModified: Date; changeFrequency: "daily" | "weekly"; priority: number }> = [];

  urls.push({
    url: SITE_URL,
    lastModified: new Date(),
    changeFrequency: "daily",
    priority: 1,
  });
  urls.push({
    url: `${SITE_URL}/jobs`,
    lastModified: new Date(),
    changeFrequency: "daily",
    priority: 0.9,
  });
  urls.push({
    url: `${SITE_URL}/jobs/remote`,
    lastModified: new Date(),
    changeFrequency: "daily",
    priority: 0.85,
  });

  // Country pages
  const countryRows = await db
    .select({ slug: countries.slug, updatedAt: countries.updatedAt })
    .from(countries)
    .where(eq(countries.isActive, true));

  for (const c of countryRows) {
    urls.push({
      url: `${SITE_URL}/jobs/${c.slug}`,
      lastModified: c.updatedAt ?? new Date(),
      changeFrequency: "weekly",
      priority: 0.8,
    });
  }

  // City pages
  const cityRows = await db
    .select({ slug: cities.slug, countryId: cities.countryId, updatedAt: cities.updatedAt })
    .from(cities)
    .where(eq(cities.isActive, true));

  for (const city of cityRows) {
    const country = await db
      .select({ slug: countries.slug })
      .from(countries)
      .where(eq(countries.id, city.countryId))
      .limit(1);
    if (!country[0]) continue;
    urls.push({
      url: `${SITE_URL}/jobs/${country[0].slug}/${city.slug}`,
      lastModified: city.updatedAt ?? new Date(),
      changeFrequency: "weekly",
      priority: 0.75,
    });
  }

  // Industry pages
  const industryRows = await db
    .select({ slug: industries.slug, updatedAt: industries.updatedAt })
    .from(industries)
    .where(eq(industries.isActive, true));

  for (const ind of industryRows) {
    urls.push({
      url: `${SITE_URL}/jobs/industry/${ind.slug}`,
      lastModified: ind.updatedAt ?? new Date(),
      changeFrequency: "weekly",
      priority: 0.75,
    });
  }

  // Profession pages
  const professionRows = await db
    .select({ slug: professions.slug, updatedAt: professions.updatedAt })
    .from(professions)
    .where(eq(professions.isActive, true));

  for (const prof of professionRows) {
    urls.push({
      url: `${SITE_URL}/jobs/profession/${prof.slug}`,
      lastModified: prof.updatedAt ?? new Date(),
      changeFrequency: "weekly",
      priority: 0.7,
    });
  }

  // Remote country pages
  for (const c of countryRows) {
    urls.push({
      url: `${SITE_URL}/jobs/remote/${c.slug}`,
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 0.8,
    });
  }

  // Individual job pages
  const publishedJobs = await db
    .select({
      slug: jobs.slug,
      updatedAt: jobs.updatedAt,
    })
    .from(jobs)
    .where(and(isNull(jobs.providerId), eq(jobs.status, "published")))
    .orderBy(desc(jobs.updatedAt))
    .limit(5000);

  for (const job of publishedJobs) {
    urls.push({
      url: `${SITE_URL}/jobs/${job.slug}`,
      lastModified: job.updatedAt ?? new Date(),
      changeFrequency: "weekly",
      priority: 0.8,
    });
  }

  return urls;
}
