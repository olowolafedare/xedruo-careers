import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { and, desc, isNull } from "drizzle-orm";

import { getDb } from "@/src/lib/db";
import { jobs } from "@/src/lib/db/schema";
import { getActiveCountries, getCategoryLinks, getCityLinks, getCountryLinks, getRemoteCountryLinks, isOpenJob, isRemoteJob, listJobs, MIN_CITY_JOBS, SITE_URL } from "@/src/lib/seo/job-pages";

/** Every page Google should know about. Only pages with open jobs are listed, so none leads nowhere. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // Made for each visit, so a new job is listed at once and an expired one is gone.
  await connection();
  const [countries, activeCountries, remoteCountries, categories, remote, ownJobs] = await Promise.all([
    getCountryLinks(),
    getActiveCountries(),
    getRemoteCountryLinks(),
    getCategoryLinks(),
    listJobs(isRemoteJob, 1),
    // Imported jobs are left out, because the same adverts are already on other sites.
    getDb().select({ slug: jobs.slug, updatedAt: jobs.updatedAt }).from(jobs).where(and(isNull(jobs.providerId), isOpenJob())).orderBy(desc(jobs.updatedAt)).limit(5000),
  ]);
  const codes = new Map(activeCountries.map(({ slug, code }) => [slug, code]));
  const cities = await Promise.all(countries.map(async (country) =>
    (await getCityLinks(codes.get(country.slug) ?? "")).filter(({ total }) => total >= MIN_CITY_JOBS).map((city) => ({ path: `/jobs/${country.slug}/${city.slug}`, latest: city.latest }))));

  const page = (path: string, priority: number, lastModified?: Date) => ({ url: `${SITE_URL}${path}`, priority, changeFrequency: "daily" as const, ...(lastModified && { lastModified }) });
  return [
    page("", 1),
    page("/jobs", 0.9),
    ...(remote.total ? [page("/jobs/remote", 0.8)] : []),
    ...countries.map(({ slug, latest }) => page(`/jobs/${slug}`, 0.8, latest)),
    ...categories.map(({ slug, latest }) => page(`/jobs/category/${slug}`, 0.8, latest)),
    ...cities.flat().map(({ path, latest }) => page(path, 0.7, latest)),
    ...remoteCountries.map(({ slug, latest }) => page(`/jobs/remote/${slug}`, 0.7, latest)),
    ...ownJobs.map(({ slug, updatedAt }) => page(`/jobs/${slug}`, 0.8, updatedAt)),
  ];
}
