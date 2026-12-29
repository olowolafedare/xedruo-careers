import type { Metadata } from "next";
import { connection } from "next/server";
import { and, eq, sql } from "drizzle-orm";

import CountryJobsPage, { getCountryMetadata } from "@/src/app/(public)/jobs/[country]/page";
import JobDetailPage from "@/src/features/jobs/components/job-detail-page";
import { getDb } from "@/src/lib/db";
import { companies, jobs } from "@/src/lib/db/schema";
import { getJobMetaDescription, getJobMetaTitle } from "@/src/lib/seo/job-meta";
import { getCountryBySlug, isOpenJob, SITE_URL } from "@/src/lib/seo/job-pages";

export const instant = false;

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ apply?: string; page?: string }>;
};

/** /jobs/nigeria lists jobs in a country. A job's own address ends in a code, such as -99ff1f62. */
async function isCountry(slug: string) {
  return !/-[0-9a-f]{8}$/.test(slug) && Boolean(await getCountryBySlug(slug));
}

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  await connection();
  const { slug } = await params;
  if (await isCountry(slug)) return getCountryMetadata({ params: Promise.resolve({ country: slug }), searchParams });

  const isId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(slug);
  const [job] = await getDb()
    .select({
      slug: jobs.slug,
      title: jobs.title,
      description: jobs.description,
      location: jobs.location,
      workplaceType: jobs.workplaceType,
      employmentType: jobs.employmentType,
      salaryMin: jobs.salaryMin,
      salaryMax: jobs.salaryMax,
      salaryCurrency: jobs.salaryCurrency,
      companyName: sql<string | null>`COALESCE(${jobs.companyName}, ${companies.name})`,
    })
    .from(jobs)
    .leftJoin(companies, eq(jobs.companyId, companies.id))
    .where(and(isId ? eq(jobs.id, slug) : eq(jobs.slug, slug), isOpenJob()))
    .limit(1);
  if (!job) return { title: "This job is no longer open", robots: { index: false, follow: true } };

  const title = getJobMetaTitle(job);
  const description = getJobMetaDescription(job);
  const url = `${SITE_URL}/jobs/${job.slug}`;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, siteName: "Xedruo Career", type: "website" },
  };
}

export default async function PublicJobDetailPage(props: Props) {
  const { slug } = await props.params;
  await connection();
  if (await isCountry(slug)) return <CountryJobsPage params={Promise.resolve({ country: slug })} searchParams={props.searchParams} />;
  return (
    <main className="min-h-screen bg-[#F8FAFF] text-[#0B1B3D] overflow-x-hidden">
      <JobDetailPage {...props} />
    </main>
  );
}
