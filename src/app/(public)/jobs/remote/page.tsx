import type { Metadata } from "next";
import { connection } from "next/server";

import { countJobs, getLandingMetadata, JobLanding, toLinks } from "@/src/features/jobs/components/job-landing";
import { getCategoryLinks, getRemoteCountryLinks, isRemoteJob, listJobs, readPage } from "@/src/lib/seo/job-pages";

type Props = { searchParams: Promise<{ page?: string | string[] }> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  await connection();
  const page = readPage((await searchParams).page);
  const { total } = await listJobs(isRemoteJob, 1);
  return getLandingMetadata({
    title: "Remote jobs",
    description: `${total ? `See ${countJobs(total, "open remote job")}` : "Remote jobs"} you can do from home. Browse work-from-home roles by country and category, and apply on Xedruo Career.`,
    path: "/jobs/remote",
    page,
    total,
  });
}

export default async function RemoteJobsPage({ searchParams }: Props) {
  await connection();
  const page = readPage((await searchParams).page);
  const [jobs, countries, categories] = await Promise.all([listJobs(isRemoteJob, page), getRemoteCountryLinks(), getCategoryLinks()]);
  return (
    <JobLanding
      {...jobs}
      heading="Remote jobs"
      intro={jobs.total ? `${countJobs(jobs.total)} you can do from home. Check each job for the countries it is open to.` : "There are no open remote jobs today."}
      crumbs={[]}
      path="/jobs/remote"
      page={page}
      groups={[
        { title: "Remote jobs by country", links: toLinks(countries, "/jobs/remote") },
        { title: "Job categories", links: toLinks(categories, "/jobs/category") },
      ]}
    />
  );
}
