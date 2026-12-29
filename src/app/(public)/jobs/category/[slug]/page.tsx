import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";

import { countJobs, getLandingMetadata, JobLanding, toLinks } from "@/src/features/jobs/components/job-landing";
import { getCategoryFilter, getCategoryLinks, getCountryLinks, listJobs, readPage } from "@/src/lib/seo/job-pages";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ page?: string | string[] }> };

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  await connection();
  const [{ slug }, search] = await Promise.all([params, searchParams]);
  const [category, links] = await Promise.all([getCategoryFilter(slug), getCategoryLinks()]);
  if (!category) return { title: "Page not found", robots: { index: false } };
  const total = links.find((link) => link.slug === slug)?.total ?? 0;
  return getLandingMetadata({
    title: `${category.name} jobs`,
    description: `${total ? `See ${countJobs(total, `open ${category.name} job`)}` : `${category.name} jobs`} from employers in Nigeria and around the world. Compare roles, pay and location, and apply on Xedruo Career.`,
    path: `/jobs/category/${slug}`,
    page: readPage(search.page),
    total,
  });
}

export default async function CategoryJobsPage({ params, searchParams }: Props) {
  await connection();
  const [{ slug }, search] = await Promise.all([params, searchParams]);
  const category = await getCategoryFilter(slug);
  if (!category) notFound();
  const page = readPage(search.page);
  const [jobs, categories, countries] = await Promise.all([listJobs(category.where, page), getCategoryLinks(), getCountryLinks()]);
  return (
    <JobLanding
      {...jobs}
      heading={`${category.name} jobs`}
      intro={jobs.total ? `${countJobs(jobs.total)} in ${category.name}. The newest are first.` : `There are no open jobs in ${category.name} today.`}
      crumbs={[]}
      path={`/jobs/category/${slug}`}
      page={page}
      groups={[
        { title: "Other categories", links: toLinks(categories.filter((link) => link.slug !== slug), "/jobs/category") },
        { title: "Jobs by country", links: toLinks(countries, "/jobs") },
      ]}
    />
  );
}
