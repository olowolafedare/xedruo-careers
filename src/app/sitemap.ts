import { getDb } from "@/src/lib/db";
import { jobs } from "@/src/lib/db/schema";
import { eq, desc, isNull, and } from "drizzle-orm";

const SITE_URL = "https://hireuo.xedruo.com";

export default async function sitemap() {
  const db = getDb();

  const publishedJobs = await db
    .select({
      slug: jobs.slug,
      updatedAt: jobs.updatedAt,
    })
    .from(jobs)
    .where(and(isNull(jobs.providerId), eq(jobs.status, "published")))
    .orderBy(desc(jobs.updatedAt))
    .limit(5000);

  const jobUrls = publishedJobs.map((job) => ({
    url: `${SITE_URL}/jobs/${job.slug}`,
    lastModified: job.updatedAt ?? new Date(),
    changeFrequency: "weekly" as const,
    priority: 0.8,
  }));

  return [
    {
      url: SITE_URL,
      lastModified: new Date(),
      changeFrequency: "daily" as const,
      priority: 1,
    },
    {
      url: `${SITE_URL}/jobs`,
      lastModified: new Date(),
      changeFrequency: "daily" as const,
      priority: 0.9,
    },
    ...jobUrls,
  ];
}
