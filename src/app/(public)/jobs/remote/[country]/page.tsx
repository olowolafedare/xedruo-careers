import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { and } from "drizzle-orm";

import { countJobs, getLandingMetadata, JobLanding, toLinks } from "@/src/features/jobs/components/job-landing";
import { getCategoryLinks, getCountryBySlug, getRemoteCountryLinks, isRemoteJob, listJobs, placeFilter, readPage } from "@/src/lib/seo/job-pages";

type Props = { params: Promise<{ country: string }>; searchParams: Promise<{ page?: string | string[] }> };

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  await connection();
  const [{ country: slug }, search] = await Promise.all([params, searchParams]);
  const [country, links] = await Promise.all([getCountryBySlug(slug), getRemoteCountryLinks()]);
  if (!country) return { title: "Page not found", robots: { index: false } };
  const total = links.find((link) => link.slug === slug)?.total ?? 0;
  return getLandingMetadata({
    title: `Remote jobs in ${country.name}`,
    description: `${total ? `See ${countJobs(total, "open remote job")}` : "Remote jobs"} in ${country.name}. Work from home for employers hiring there, and apply on Xedruo Career.`,
    path: `/jobs/remote/${slug}`,
    page: readPage(search.page),
    total,
  });
}

export default async function RemoteCountryJobsPage({ params, searchParams }: Props) {
  await connection();
  const [{ country: slug }, search] = await Promise.all([params, searchParams]);
  const country = await getCountryBySlug(slug);
  if (!country) notFound();
  const page = readPage(search.page);
  const [jobs, countries, categories] = await Promise.all([
    placeFilter(country.code).then((where) => listJobs(and(where, isRemoteJob)!, page)),
    getRemoteCountryLinks(), getCategoryLinks(),
  ]);
  return (
    <JobLanding
      {...jobs}
      heading={`Remote jobs in ${country.name}`}
      intro={jobs.total ? `${countJobs(jobs.total)} you can do from home in ${country.name}.` : `There are no open remote jobs in ${country.name} today.`}
      crumbs={[{ name: "Remote jobs", path: "/jobs/remote" }]}
      path={`/jobs/remote/${slug}`}
      page={page}
      groups={[
        { title: "Remote jobs in other countries", links: toLinks(countries.filter((link) => link.slug !== slug), "/jobs/remote") },
        { title: "Job categories", links: toLinks(categories, "/jobs/category") },
      ]}
    />
  );
}
