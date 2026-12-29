import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";

import { countJobs, getLandingMetadata, JobLanding, toLinks } from "@/src/features/jobs/components/job-landing";
import { getCategoryLinks, getCityLinks, getCountryBySlug, listJobs, MIN_CITY_JOBS, placeFilter, readPage } from "@/src/lib/seo/job-pages";

/** The country is called "slug" because it shares its place in the address with the job pages. */
type Props = { params: Promise<{ slug: string; city: string }>; searchParams: Promise<{ page?: string | string[] }> };

async function getCity({ slug, city }: { slug: string; city: string }) {
  await connection();
  const country = await getCountryBySlug(slug);
  if (!country) return null;
  const cities = await getCityLinks(country.code);
  const found = cities.find((link) => link.slug === city);
  return found ? { country, cities, city: found } : null;
}

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const [values, search] = await Promise.all([params, searchParams]);
  const found = await getCity(values);
  if (!found) return { title: "Page not found", robots: { index: false } };
  const { city, country } = found;
  return getLandingMetadata({
    title: `Jobs in ${city.name}, ${country.name}`,
    description: `See ${countJobs(city.total)} in ${city.name}, ${country.name}. Find full-time, part-time and contract work near you and apply on Xedruo Career.`,
    path: `/jobs/${country.slug}/${city.slug}`,
    page: readPage(search.page),
    total: city.total,
    minimum: MIN_CITY_JOBS,
  });
}

export default async function CityJobsPage({ params, searchParams }: Props) {
  const [values, search] = await Promise.all([params, searchParams]);
  const found = await getCity(values);
  if (!found) notFound();
  const { city, cities, country } = found;
  const page = readPage(search.page);
  const [jobs, categories] = await Promise.all([placeFilter(country.code, city.slug).then((where) => listJobs(where, page)), getCategoryLinks()]);
  return (
    <JobLanding
      {...jobs}
      heading={`Jobs in ${city.name}`}
      intro={`${countJobs(jobs.total)} in ${city.name}, ${country.name}. The newest are first.`}
      crumbs={[{ name: country.name, path: `/jobs/${country.slug}` }]}
      path={`/jobs/${country.slug}/${city.slug}`}
      page={page}
      groups={[
        { title: `Other cities in ${country.name}`, links: toLinks(cities.filter((link) => link.slug !== city.slug), `/jobs/${country.slug}`) },
        { title: "Job categories", links: toLinks(categories, "/jobs/category") },
      ]}
    />
  );
}
