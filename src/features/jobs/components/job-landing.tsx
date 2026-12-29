import Link from "next/link";
import type { Metadata } from "next";
import { BriefcaseBusiness, ChevronLeft, ChevronRight, MapPin } from "lucide-react";

import BrandLogo from "@/src/components/shared/brand-logo";
import { CompanyMark } from "@/src/components/candidate/company-mark";
import { formatEmploymentType, formatJobPlace, formatSalary, formatWorkplaceType } from "@/src/lib/hireuo-jobs";
import { generateBreadcrumbSchema } from "@/src/lib/seo/job-posting";
import { PAGE_SIZE, SITE_URL, type BrowseLink, type listJobs } from "@/src/lib/seo/job-pages";
import { JsonLd } from "@/src/lib/seo/json-ld";
import { JobDataCredit } from "./job-data-credit";

export type Crumb = { name: string; path: string };
export type LinkGroup = { title: string; links: { href: string; label: string; total?: number }[] };

export const toLinks = (links: BrowseLink[], base: string, limit = 12) =>
  links.slice(0, limit).map(({ name, slug, total }) => ({ href: `${base}/${slug}`, label: name, total }));

export const countJobs = (total: number, kind = "open job") => `${total.toLocaleString("en")} ${kind}${total === 1 ? "" : "s"}`;

/** One set of tags for every page that lists jobs. Pages with too few jobs stay out of Google. */
export function getLandingMetadata({ title, description, path, page, total, minimum = 1 }: { title: string; description: string; path: string; page: number; total: number; minimum?: number }): Metadata {
  const url = `${SITE_URL}${path}${page > 1 ? `?page=${page}` : ""}`;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const pageTitle = page > 1 ? `${title}, page ${page}` : title;
  return {
    title: pageTitle,
    description,
    alternates: { canonical: url },
    robots: { index: total >= minimum && page <= pages, follow: true },
    openGraph: { title: pageTitle, description, url, siteName: "Xedruo Career", type: "website" },
  };
}

export function BrowseLinks({ groups }: { groups: LinkGroup[] }) {
  const shown = groups.filter(({ links }) => links.length);
  if (!shown.length) return null;
  return (
    <nav aria-label="Browse more jobs" className="mt-10 grid gap-8 border-t border-[#E2E8F0] pt-8 sm:grid-cols-2">
      {shown.map(({ title, links }) => (
        <div key={title}>
          <h2 className="text-lg font-bold tracking-tight text-[#0B1B3D]">{title}</h2>
          <ul className="mt-3 flex flex-wrap gap-2">
            {links.map(({ href, label, total }) => (
              <li key={href}>
                <Link href={href} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3.5 text-sm font-semibold text-[#0B1B3D] transition hover:border-blue-200 hover:text-[#1746D1]">
                  {label}{total !== undefined && <span className="font-medium tabular-nums text-[#64748B]">{total.toLocaleString("en")}</span>}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

export function JobLanding({ heading, intro, crumbs, path, page, rows, total, groups }: {
  heading: string;
  intro: string;
  /** The pages above this one. This page is added at the end. */
  crumbs: Crumb[];
  path: string;
  page: number;
  groups: LinkGroup[];
} & Awaited<ReturnType<typeof listJobs>>) {
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const trail = [{ name: "All jobs", path: "/jobs" }, ...crumbs];
  const link = (target: number) => (target > 1 ? `${path}?page=${target}` : path);
  const arrow = "inline-flex min-h-11 items-center gap-1 rounded-xl border border-[#E2E8F0] bg-white px-4 text-sm font-bold text-[#0B1B3D] transition hover:border-blue-200 hover:text-[#1746D1]";
  return (
    <main className="min-h-screen bg-[#F8FAFF] text-[#0B1B3D]">
      <JsonLd data={generateBreadcrumbSchema([...trail, { name: heading, path }].map((crumb) => ({ name: crumb.name, url: `${SITE_URL}${crumb.path}` })))} />
      <header className="border-b border-[#E2E8F0] bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-5 py-3.5 sm:px-8">
          <BrandLogo compact />
          <Link href="/account?next=%2Fapplicant" className="inline-flex min-h-11 items-center rounded-xl bg-[#1746D1] px-4 text-sm font-bold text-white transition hover:bg-[#1237a8]">Sign in</Link>
        </div>
      </header>
      <div className="mx-auto max-w-6xl px-5 py-8 sm:px-8 sm:py-10">
        <nav aria-label="Breadcrumb">
          <ol className="flex flex-wrap items-center gap-x-1.5 text-sm font-semibold text-[#64748B]">
            {trail.map((crumb) => <li key={crumb.path} className="flex items-center gap-1.5"><Link href={crumb.path} className="py-1.5 hover:text-[#1746D1] hover:underline">{crumb.name}</Link><ChevronRight size={14} aria-hidden="true" className="last-of-type:text-[#94A3B8]" /></li>)}
          </ol>
        </nav>
        <h1 className="mt-2 text-balance text-3xl font-extrabold tracking-tight sm:text-4xl">{heading}</h1>
        <p className="mt-2 max-w-2xl text-base leading-7 text-[#64748B]">{intro}</p>

        {rows.length ? (
          <ul className="mt-6 grid gap-3 md:grid-cols-2">
            {rows.map((job) => (
              <li key={job.id}>
                <Link href={`/jobs/${job.slug}`} className="group flex h-full items-start gap-3.5 rounded-2xl border border-[#E2E8F0] bg-white p-4 transition hover:border-blue-200 sm:p-5">
                  <CompanyMark name={job.companyName} logoUrl={job.logoUrl} />
                  <div className="min-w-0 flex-1">
                    <h2 className="break-words text-[17px] font-bold leading-snug group-hover:text-[#1746D1]">{job.title}</h2>
                    <p className="mt-0.5 break-words text-sm text-[#475569]">{job.companyName || "Company not disclosed"}</p>
                    <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-[#64748B]">
                      <span className="inline-flex items-center gap-1"><MapPin size={13} className="shrink-0" aria-hidden="true" />{formatJobPlace(job.location)}</span>
                      <span>{formatWorkplaceType(job.workplaceType)}, {formatEmploymentType(job.employmentType).toLowerCase()}</span>
                      {job.salaryMin || job.salaryMax ? <span className="font-semibold text-[#475569]">{formatSalary(job.salaryMin, job.salaryMax, job.salaryCurrency)}</span> : null}
                    </p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <section className="mt-6 rounded-2xl border border-[#E2E8F0] bg-white px-6 py-12 text-center">
            <span className="mx-auto grid size-12 place-items-center rounded-xl bg-blue-50 text-[#1746D1]"><BriefcaseBusiness size={22} aria-hidden="true" /></span>
            <h2 className="mt-4 text-lg font-bold">No open jobs here right now</h2>
            <p className="mx-auto mt-1.5 max-w-md text-sm leading-6 text-[#64748B]">New jobs are added every day. See everything that is open now.</p>
            <Link href="/jobs" className="mt-5 inline-flex min-h-11 items-center rounded-xl bg-[#1746D1] px-5 text-sm font-bold text-white transition hover:bg-[#1237a8]">See all jobs</Link>
          </section>
        )}

        {pages > 1 && (
          <nav aria-label="Pages" className="mt-6 flex items-center justify-center gap-4">
            {page > 1 && <Link href={link(Math.min(page - 1, pages))} rel="prev" className={arrow}><ChevronLeft size={16} aria-hidden="true" />Previous</Link>}
            <span className="text-sm font-semibold tabular-nums text-[#64748B]">Page {Math.min(page, pages)} of {pages}</span>
            {page < pages && <Link href={link(page + 1)} rel="next" className={arrow}>Next<ChevronRight size={16} aria-hidden="true" /></Link>}
          </nav>
        )}
        <BrowseLinks groups={groups} />
        {rows.some((job) => job.sourceProvider === "headcountlabs") && <div className="mt-8"><JobDataCredit /></div>}
      </div>
    </main>
  );
}
