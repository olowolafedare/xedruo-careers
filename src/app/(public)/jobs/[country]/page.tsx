import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";

import { countJobs, getLandingMetadata, JobLanding, toLinks } from "@/src/features/jobs/components/job-landing";
import { getCategoryLinks, getCityLinks, getCountryBySlug, getCountryLinks, getRemoteCountryLinks, listJobs, placeFilter, readPage } from "@/src/lib/seo/job-pages";

type Props = { params: Promise<{ country: string }>; searchParams: Promise<{ page?: string | string[] }> };

/* Opened by the job page, because /jobs/nigeria and /jobs/some-job share one address pattern. */

export async function getCountryMetadata({ params, searchParams }: Props): Promise<Metadata> {
  await connection();
  const [{ country: slug }, search] = await Promise.all([params, searchParams]);
  const [country, links] = await Promise.all([getCountryBySlug(slug), getCountryLinks()]);
  if (!country) return { title: "Page not found", robots: { index: false } };
  const total = links.find((link) => link.slug === slug)?.total ?? 0;
  return getLandingMetadata({
    title: `Jobs in ${country.name}`,
    description: `${total ? `See ${countJobs(total)} in ${country.name}` : `Jobs in ${country.name}`}. Browse full-time, part-time and remote work by city and category, and apply on Xedruo Career.`,
    path: `/jobs/${slug}`,
    page: readPage(search.page),
    total,
  });
}

export default async function CountryJobsPage({ params, searchParams }: Props) {
  await connection();
  const [{ country: slug }, search] = await Promise.all([params, searchParams]);
  const country = await getCountryBySlug(slug);
  if (!country) notFound();
  const page = readPage(search.page);
  const [jobs, cities, categories, countries, remote] = await Promise.all([
    placeFilter(country.code).then((where) => listJobs(where, page)),
    getCityLinks(country.code), getCategoryLinks(), getCountryLinks(), getRemoteCountryLinks(),
  ]);
  const remoteHere = remote.find((link) => link.slug === slug);
  return (
    <JobLanding
      {...jobs}
      heading={`Jobs in ${country.name}`}
      intro={jobs.total ? `${countJobs(jobs.total)} in ${country.name}. The newest are first.` : `There are no open jobs in ${country.name} today.`}
      crumbs={[]}
      path={`/jobs/${slug}`}
      page={page}
      groups={[
        { title: `Cities in ${country.name}`, links: toLinks(cities, `/jobs/${slug}`) },
        { title: "Job categories", links: toLinks(categories, "/jobs/category") },
        { title: "Remote work", links: [...(remoteHere ? [{ href: `/jobs/remote/${slug}`, label: `Remote jobs in ${country.name}`, total: remoteHere.total }] : []), { href: "/jobs/remote", label: "All remote jobs" }] },
        { title: "Other countries", links: toLinks(countries.filter((link) => link.slug !== slug), "/jobs") },
      ]}
    />
  );
}
