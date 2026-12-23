import { getDb } from "@/src/lib/db";
import { jobs, countries, cities, industries, professions, jobIndustryAssignments, jobProfessionAssignments } from "@/src/lib/db/schema";
import { and, eq, desc, isNull, gt, count, sql } from "drizzle-orm";

const SITE_URL = "https://hireuo.xedruo.com";
const activeJob = and(eq(jobs.status, "published"), gt(jobs.expiresAt, new Date()));

export default async function sitemap() {
  const db = getDb();
  const urls: Array<{ url: string; lastModified: Date; changeFrequency: "daily" | "weekly"; priority: number }> = [];

  urls.push(
    { url: SITE_URL, lastModified: new Date(), changeFrequency: "daily", priority: 1 },
    { url: `${SITE_URL}/jobs`, lastModified: new Date(), changeFrequency: "daily", priority: 0.9 },
    { url: `${SITE_URL}/jobs/remote`, lastModified: new Date(), changeFrequency: "daily", priority: 0.85 },
  );

  // Only expose country landing pages with live, published inventory.
  const countryRows = await db
    .select({ id: countries.id, slug: countries.slug, updatedAt: countries.updatedAt })
    .from(countries)
    .innerJoin(jobs, eq(jobs.countryId, countries.id))
    .where(and(eq(countries.isActive, true), activeJob))
    .groupBy(countries.id)
    .orderBy(countries.slug);

  for (const c of countryRows) {
    urls.push({ url: `${SITE_URL}/jobs/${c.slug}`, lastModified: c.updatedAt ?? new Date(), changeFrequency: "daily", priority: 0.8 });
  }

  // City pages enter the sitemap only when the city has live listings.
  const cityRows = await db
    .select({ citySlug: cities.slug, countrySlug: countries.slug, updatedAt: cities.updatedAt })
    .from(cities)
    .innerJoin(countries, eq(cities.countryId, countries.id))
    .innerJoin(jobs, eq(jobs.cityId, cities.id))
    .where(and(eq(cities.isActive, true), eq(countries.isActive, true), activeJob))
    .groupBy(cities.id, countries.slug)
    .orderBy(countries.slug, cities.slug);

  for (const city of cityRows) {
    urls.push({ url: `${SITE_URL}/jobs/${city.countrySlug}/${city.citySlug}`, lastModified: city.updatedAt ?? new Date(), changeFrequency: "daily", priority: 0.75 });
  }

  const industryRows = await db
    .select({ slug: industries.slug, updatedAt: industries.updatedAt })
    .from(industries)
    .innerJoin(jobIndustryAssignments, eq(jobIndustryAssignments.industryId, industries.id))
    .innerJoin(jobs, eq(jobs.id, jobIndustryAssignments.jobId))
    .where(and(eq(industries.isActive, true), activeJob))
    .groupBy(industries.id)
    .orderBy(industries.slug);

  for (const ind of industryRows) {
    urls.push({ url: `${SITE_URL}/jobs/industry/${ind.slug}`, lastModified: ind.updatedAt ?? new Date(), changeFrequency: "daily", priority: 0.75 });
  }

  const professionRows = await db
    .select({ slug: professions.slug, updatedAt: professions.updatedAt })
    .from(professions)
    .innerJoin(jobProfessionAssignments, eq(jobProfessionAssignments.professionId, professions.id))
    .innerJoin(jobs, eq(jobs.id, jobProfessionAssignments.jobId))
    .where(and(eq(professions.isActive, true), activeJob))
    .groupBy(professions.id)
    .orderBy(professions.slug);

  for (const prof of professionRows) {
    urls.push({ url: `${SITE_URL}/jobs/profession/${prof.slug}`, lastModified: prof.updatedAt ?? new Date(), changeFrequency: "daily", priority: 0.7 });
  }

  // Remote country pages require a live remote role explicitly eligible in that country.
  for (const c of countryRows) {
    const [remoteCount] = await db
      .select({ total: count() })
      .from(jobs)
      .where(and(
        eq(jobs.status, "published"),
        eq(jobs.workplaceType, "remote"),
        gt(jobs.expiresAt, new Date()),
        sql`${jobs.remoteEligibleCountries} @> ${JSON.stringify([c.slug])}::jsonb`,
      ));
    if (remoteCount.total > 0) {
      urls.push({ url: `${SITE_URL}/jobs/remote/${c.slug}`, lastModified: new Date(), changeFrequency: "daily", priority: 0.8 });
    }
  }

  const publishedJobs = await db
    .select({ slug: jobs.slug, updatedAt: jobs.updatedAt })
    .from(jobs)
    .where(and(isNull(jobs.providerId), activeJob))
    .orderBy(desc(jobs.updatedAt))
    .limit(5000);

  for (const job of publishedJobs) {
    urls.push({ url: `${SITE_URL}/jobs/${job.slug}`, lastModified: job.updatedAt ?? new Date(), changeFrequency: "daily", priority: 0.8 });
  }

  return urls;
}
