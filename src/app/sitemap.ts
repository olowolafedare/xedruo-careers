import { MetadataRoute } from "next";
import { getDb } from "@/src/lib/db";
import { 
  jobs, 
  countries, 
  states, 
  cities, 
  industries, 
  professions,
  companies
} from "@/src/lib/db/schema";
import { eq, gt, count, sql, and } from "drizzle-orm";

const BASE_URL = process.env.HIREUO_APP_ORIGIN || "https://hireuo.xedruo.com";

async function getPublishedJobCount() {
  const db = getDb();
  const result = await db
    .select({ count: count() })
    .from(jobs)
    .where(and(
      eq(jobs.status, "published"),
      gt(jobs.expiresAt, new Date())
    ));
  return result[0]?.count || 0;
}

async function getLandingPages() {
  const db = getDb();
  const MIN_JOBS_THRESHOLD = 5;
  
  const pages: Array<{ url: string; lastModified: Date; changeFrequency: "daily" | "weekly" | "monthly"; priority: number }> = [];
  
  // Home page
  pages.push({
    url: BASE_URL,
    lastModified: new Date(),
    changeFrequency: "daily",
    priority: 1.0,
  });
  
  // Jobs index
  pages.push({
    url: `${BASE_URL}/jobs`,
    lastModified: new Date(),
    changeFrequency: "daily",
    priority: 0.9,
  });
  
  // Remote jobs index
  pages.push({
    url: `${BASE_URL}/jobs/remote`,
    lastModified: new Date(),
    changeFrequency: "daily",
    priority: 0.8,
  });
  
  // Countries with sufficient jobs
  const countryJobs = await db
    .select({
      country: countries,
      jobCount: count(jobs.id),
    })
    .from(jobs)
    .innerJoin(countries, eq(jobs.countryId, countries.id))
    .where(and(
      eq(jobs.status, "published"),
      gt(jobs.expiresAt, new Date()),
      eq(countries.isActive, true)
    ))
    .groupBy(countries.id)
    .having(sql`COUNT(${jobs.id}) >= ${MIN_JOBS_THRESHOLD}`);
  
  for (const { country, jobCount } of countryJobs) {
    pages.push({
      url: `${BASE_URL}/jobs/${country.slug}`,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 0.8,
    });
    
    // Remote for country
    pages.push({
      url: `${BASE_URL}/jobs/remote/${country.slug}`,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 0.7,
    });
    
    // States/cities with sufficient jobs
    const cityJobs = await db
      .select({
        city: cities,
        state: states,
        jobCount: count(jobs.id),
      })
      .from(jobs)
      .innerJoin(cities, eq(jobs.cityId, cities.id))
      .leftJoin(states, eq(cities.stateId, states.id))
      .where(and(
        eq(jobs.status, "published"),
        eq(jobs.countryId, country.id),
        gt(jobs.expiresAt, new Date()),
        eq(cities.isActive, true)
      ))
      .groupBy(cities.id, states.id)
      .having(sql`COUNT(${jobs.id}) >= ${MIN_JOBS_THRESHOLD}`);
    
    for (const { city, state, jobCount } of cityJobs) {
      pages.push({
        url: `${BASE_URL}/jobs/${country.slug}/${city.slug}`,
        lastModified: new Date(),
        changeFrequency: "daily",
        priority: 0.7,
      });
    }
  }
  
  // Industries with sufficient jobs
  const industryJobs = await db
    .select({
      industry: industries,
      jobCount: count(jobs.id),
    })
    .from(jobs)
    .innerJoin(sql`hireuo_job_industry_assignments jia`, sql`${jobs.id} = jia.job_id`)
    .innerJoin(industries, sql`jia.industry_id = ${industries.id}`)
    .where(and(
      eq(jobs.status, "published"),
      gt(jobs.expiresAt, new Date()),
      eq(industries.isActive, true)
    ))
    .groupBy(industries.id)
    .having(sql`COUNT(${jobs.id}) >= ${MIN_JOBS_THRESHOLD}`);
  
  for (const { industry, jobCount } of industryJobs) {
    pages.push({
      url: `${BASE_URL}/jobs/industry/${industry.slug}`,
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 0.7,
    });
  }
  
  // Professions with sufficient jobs
  const professionJobs = await db
    .select({
      profession: professions,
      jobCount: count(jobs.id),
    })
    .from(jobs)
    .innerJoin(sql`hireuo_job_profession_assignments jpa`, sql`${jobs.id} = jpa.job_id`)
    .innerJoin(professions, sql`jpa.profession_id = ${professions.id}`)
    .where(and(
      eq(jobs.status, "published"),
      gt(jobs.expiresAt, new Date()),
      eq(professions.isActive, true)
    ))
    .groupBy(professions.id)
    .having(sql`COUNT(${jobs.id}) >= ${MIN_JOBS_THRESHOLD}`);
  
  for (const { profession, jobCount } of professionJobs) {
    pages.push({
      url: `${BASE_URL}/jobs/profession/${profession.slug}`,
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 0.6,
    });
  }
  
  return pages;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [landingPages] = await Promise.all([
    getLandingPages(),
  ]);
  
  // Individual job pages (limit to recent 5000 for performance)
  const db = getDb();
  const jobRows = await db
    .select({
      slug: jobs.slug,
      updatedAt: jobs.updatedAt,
    })
    .from(jobs)
    .where(and(
      eq(jobs.status, "published"),
      gt(jobs.expiresAt, new Date())
    ))
    .orderBy(sql`${jobs.updatedAt} DESC`)
    .limit(5000);
  
  const jobPages = jobRows.map(job => ({
    url: `${BASE_URL}/jobs/${job.slug}`,
    lastModified: job.updatedAt || new Date(),
    changeFrequency: "weekly" as const,
    priority: 0.8,
  }));
  
  return [...landingPages, ...jobPages];
}