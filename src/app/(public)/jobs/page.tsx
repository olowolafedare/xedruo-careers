import Link from "next/link";
import { and, count, desc, eq, gte, ilike, lte, or, sql } from "drizzle-orm";
import { AlertTriangle, ArrowLeft, ArrowRight, BriefcaseBusiness, MapPin, Search } from "lucide-react";

import BrandLogo from "@/src/components/shared/brand-logo";
import { VerifiedBadge } from "@/src/components/shared/verified-badge";
import { getVerifiedCompanyIds, jobBadgeCompanyId } from "@/src/lib/badges/store";
import { getOnHireuoCondition } from "@/src/lib/applications/route";
import { getDb } from "@/src/lib/db";
import { BrowseLinks, toLinks } from "@/src/features/jobs/components/job-landing";
import { getCategoryLinks, getCountryLinks, isOpenJob, placeFilter, readPage } from "@/src/lib/seo/job-pages";
import { JobDataCredit } from "@/src/features/jobs/components/job-data-credit";
import { companies, countries, jobs, jobProviderMappings } from "@/src/lib/db/schema";

import {
  formatEmploymentType,
  formatJobLocation,
  formatWorkplaceType,
} from "@/src/lib/hireuo-jobs";

export const instant = false;

const JOBS_PER_PAGE = 48;

const employmentTypes: Record<string, string> = {
  "Full-time": "full_time",
  full_time: "full_time",
  "Part-time": "part_time",
  part_time: "part_time",
  Contract: "contract",
  contract: "contract",
  Internship: "internship",
  internship: "internship",
  Temporary: "temporary",
  temporary: "temporary",
  Freelance: "freelance",
  freelance: "freelance",
};

function escapeLike(value: string) {
  return value.replace(/[\\%_]/g, "\\$&");
}

export default async function JobsPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    location?: string;
    apply?: string;
    industry?: string;
    type?: string;
    experience?: string;
    salaryMin?: string;
    salaryMax?: string;
    country?: string;
    page?: string;
  }>;
}) {
  const params = await searchParams;

  const query = params.q?.trim().slice(0, 100) ?? "";
  const location = params.location?.trim().slice(0, 100) ?? "";
  const industry = params.industry?.trim().slice(0, 100) ?? "";
  const type = params.type ?? "";
  const experience = params.experience ?? "";
  const salaryMin = Number(params.salaryMin);
  const salaryMax = Number(params.salaryMax);
  const country = /^[A-Za-z]{2}$/.test(params.country ?? "") ? params.country!.toUpperCase() : "";
  const applyHere = params.apply === "hireuo";
  const hasFilters = Boolean(
    applyHere ||
    query ||
      location ||
      industry ||
      type ||
      experience ||
      country ||
      (Number.isFinite(salaryMin) && salaryMin > 0) ||
      (Number.isFinite(salaryMax) && salaryMax > 0),
  );

  // Fetch active countries for the country selector dropdown
  const db = getDb();
  const allCountries = await db
    .select({
      code: countries.code,
      name: countries.name,
    })
    .from(countries)
    .where(eq(countries.isActive, true))
    .orderBy(countries.name);

  const onHireuo = await getOnHireuoCondition();
  const conditions = [isOpenJob()];
  if (applyHere) conditions.push(onHireuo);
  const countryJobs = country ? await placeFilter(country) : null;
  if (countryJobs) conditions.push(countryJobs);
  const [categoryLinks, countryLinks] = await Promise.all([getCategoryLinks(), getCountryLinks()]);

  if (query) {
    const queryMatch = or(
      ilike(jobs.title, `%${escapeLike(query)}%`),
      ilike(jobs.description, `%${escapeLike(query)}%`),
      ilike(jobs.companyName, `%${escapeLike(query)}%`),
      ilike(companies.name, `%${escapeLike(query)}%`),
    );
    if (queryMatch) conditions.push(queryMatch);
  }

  if (location) {
    conditions.push(ilike(jobs.location, `%${escapeLike(location)}%`));
  }

  if (industry) {
    const industryMatch = or(
      ilike(jobs.title, `%${escapeLike(industry)}%`),
      ilike(jobs.description, `%${escapeLike(industry)}%`),
      ilike(companies.name, `%${escapeLike(industry)}%`),
    );
    if (industryMatch) conditions.push(industryMatch);
  }

  if (type === "Remote" || type === "remote") {
    conditions.push(eq(jobs.workplaceType, "remote"));
  } else if (employmentTypes[type]) {
    conditions.push(eq(jobs.employmentType, employmentTypes[type] as
      | "full_time"
      | "part_time"
      | "contract"
      | "internship"
      | "temporary"
      | "freelance"));
  }

  if (["entry", "junior", "mid", "senior", "lead", "executive"].includes(experience)) {
    conditions.push(eq(jobs.experienceLevel, experience as
      | "entry"
      | "junior"
      | "mid"
      | "senior"
      | "lead"
      | "executive"));
  }

  if (Number.isFinite(salaryMin) && salaryMin > 0) {
    conditions.push(gte(jobs.salaryMax, salaryMin));
  }
  if (Number.isFinite(salaryMax) && salaryMax > 0) {
    conditions.push(lte(jobs.salaryMin, salaryMax));
  }

  let results: {
    id: string;
    slug: string;
    title: string;
    description: string;
    location: string | null;
    employment_type: string;
    workplace_type: string;
    created_at: Date;
    company_name: string;
    badge_company_id: string | null;
    source_country?: string | null;
    source_provider?: string | null;
    on_hireuo: boolean;
  }[] = [];

  let error = false;
  let total = 0;
  let page = readPage(params.page);

  try {
    const [counted] = await db
      .select({ value: count() })
      .from(jobs)
      .leftJoin(companies, eq(jobs.companyId, companies.id))
      .leftJoin(jobProviderMappings, and(
        eq(jobProviderMappings.providerId, jobs.providerId),
        eq(jobProviderMappings.externalJobId, jobs.externalJobId),
      ))
      .where(and(...conditions));
    total = counted?.value ?? 0;
    page = Math.min(page, Math.max(1, Math.ceil(total / JOBS_PER_PAGE)));
    results = await db
      .select({
        id: jobs.id,
        slug: jobs.slug,
        title: jobs.title,
        description: jobs.description,
        location: jobs.location,
        employment_type: jobs.employmentType,
        workplace_type: jobs.workplaceType,
        created_at: jobs.createdAt,
        company_name: sql<string>`COALESCE(${jobs.companyName}, ${companies.name})`,
        badge_company_id: jobBadgeCompanyId,
        source_country: sql<string | null>`${jobProviderMappings.rawPayload}->>'sourceCountry'`,
        source_provider: sql<string | null>`${jobProviderMappings.rawPayload}->>'sourceProvider'`,
        on_hireuo: onHireuo,
      })
      .from(jobs)
      .leftJoin(companies, eq(jobs.companyId, companies.id))
      .leftJoin(jobProviderMappings, and(
        eq(jobProviderMappings.providerId, jobs.providerId),
        eq(jobProviderMappings.externalJobId, jobs.externalJobId),
      ))
      .where(and(...conditions))
      .orderBy(desc(jobs.createdAt), jobs.id)
      .limit(JOBS_PER_PAGE)
      .offset((page - 1) * JOBS_PER_PAGE);
  } catch (err) {
    console.error("Public jobs query failed:", err);
    error = true;
  }

  const verified = await getVerifiedCompanyIds(results.map((job) => job.badge_company_id));

  const pages = Math.max(1, Math.ceil(total / JOBS_PER_PAGE));
  const pageLink = (target: number) => {
    const next = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (typeof value === "string" && value && key !== "page") next.set(key, value);
    }
    if (target > 1) next.set("page", String(target));
    const text = next.toString();
    return text ? `/jobs?${text}` : "/jobs";
  };
  const pageButton = "inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-4 text-sm font-bold text-[#0B1B3D] transition hover:border-blue-200 hover:text-[#1746D1]";

  // Build country options for the selector
  const countryOptions = allCountries.map((c) => ({
    code: c.code,
    name: c.name,
  }));

  return (
    <main className="min-h-screen bg-[#F8FAFF] text-[#0B1B3D]">
      <header className="sticky top-0 z-30 border-b border-[#E2E8F0] bg-white/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-5 py-3.5 sm:px-8">
          <BrandLogo compact />

          <div className="flex items-center gap-3 sm:gap-5">
            <Link
              href="/recruiter-onboarding"
              className="hidden text-sm font-semibold text-[#475569] transition hover:text-[#1746D1] sm:inline-flex"
            >
              Post a job
            </Link>
            <Link
              href="/account?next=%2Fapplicant"
              className="inline-flex h-10 items-center justify-center rounded-full bg-[#1746D1] px-4 text-[13px] font-bold text-white shadow-[0_12px_24px_-14px_rgba(23,70,209,0.9)] transition hover:bg-[#1237A8] sm:px-5"
            >
              Sign in to apply
            </Link>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-5 py-10 sm:px-8 sm:py-12">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#1746D1]">
            Find your next opportunity
          </p>

          <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-[#0B1B3D] sm:text-4xl">
            Explore open roles
          </h1>

          <p className="mt-2.5 text-base text-[#64748B]">
            Discover work from teams looking for their next great teammate
          </p>
        </div>

        <form
          action="/jobs"
          className="mt-8 grid gap-3.5 rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs sm:grid-cols-2 lg:grid-cols-3 sm:p-6"
        >
          <label className="relative">
            <span className="sr-only">Job title</span>
            <Search
              className="absolute left-3.5 top-3.5 text-[#94A3B8]"
              size={18}
            />
            <input
              name="q"
              defaultValue={query}
              placeholder="Job title or keyword"
              className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFF] py-2.5 pl-10 pr-3.5 text-sm text-[#0B1B3D] outline-none transition placeholder:text-[#94A3B8] focus:border-[#1746D1] focus:bg-white focus:ring-4 focus:ring-blue-100"
            />
          </label>

          <label className="relative">
            <span className="sr-only">Location</span>
            <MapPin
              className="absolute left-3.5 top-3.5 text-[#94A3B8]"
              size={18}
            />
            <input
              name="location"
              defaultValue={location}
              placeholder="City or remote"
              className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFF] py-2.5 pl-10 pr-3.5 text-sm text-[#0B1B3D] outline-none transition placeholder:text-[#94A3B8] focus:border-[#1746D1] focus:bg-white focus:ring-4 focus:ring-blue-100"
            />
          </label>

          <label>
            <span className="sr-only">Work country</span>
            <select
              name="country"
              defaultValue={country}
              className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFF] px-3.5 py-2.5 text-sm text-[#0B1B3D] outline-none transition focus:border-[#1746D1] focus:bg-white focus:ring-4 focus:ring-blue-100"
            >
              <option value="">All countries</option>
              {countryOptions.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>

          <label>
            <span className="sr-only">Industry</span>
            <input
              name="industry"
              defaultValue={industry}
              placeholder="Industry or field"
              className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFF] px-3.5 py-2.5 text-sm text-[#0B1B3D] outline-none transition placeholder:text-[#94A3B8] focus:border-[#1746D1] focus:bg-white focus:ring-4 focus:ring-blue-100"
            />
          </label>

          <label>
            <span className="sr-only">Employment type</span>
            <select
              name="type"
              defaultValue={type}
              className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFF] px-3.5 py-2.5 text-sm text-[#0B1B3D] outline-none transition focus:border-[#1746D1] focus:bg-white focus:ring-4 focus:ring-blue-100"
            >
              <option value="">All job types</option>
              <option>Full-time</option>
              <option>Part-time</option>
              <option>Contract</option>
              <option>Internship</option>
              <option>Temporary</option>
              <option>Freelance</option>
              <option>Remote</option>
            </select>
          </label>

          <label>
            <span className="sr-only">Experience level</span>
            <select
              name="experience"
              defaultValue={experience}
              className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFF] px-3.5 py-2.5 text-sm text-[#0B1B3D] outline-none transition focus:border-[#1746D1] focus:bg-white focus:ring-4 focus:ring-blue-100"
            >
              <option value="">All experience levels</option>
              <option value="entry">Entry level</option>
              <option value="junior">Junior</option>
              <option value="mid">Mid-level</option>
              <option value="senior">Senior</option>
              <option value="lead">Lead</option>
              <option value="executive">Executive</option>
            </select>
          </label>

          <div className="grid grid-cols-2 gap-2">
            <label>
              <span className="sr-only">Minimum salary</span>
              <input
                name="salaryMin"
                type="number"
                min="0"
                defaultValue={params.salaryMin}
                placeholder="Min salary"
                className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFF] px-3.5 py-2.5 text-sm text-[#0B1B3D] outline-none transition placeholder:text-[#94A3B8] focus:border-[#1746D1] focus:bg-white focus:ring-4 focus:ring-blue-100"
              />
            </label>

            <label>
              <span className="sr-only">Maximum salary</span>
              <input
                name="salaryMax"
                type="number"
                min="0"
                defaultValue={params.salaryMax}
                placeholder="Max salary"
                className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFF] px-3.5 py-2.5 text-sm text-[#0B1B3D] outline-none transition placeholder:text-[#94A3B8] focus:border-[#1746D1] focus:bg-white focus:ring-4 focus:ring-blue-100"
              />
            </label>
          </div>

          <label className="flex min-h-10 cursor-pointer items-center gap-3 text-sm font-semibold text-[#0B1B3D] sm:col-span-2 lg:col-span-3">
            <input type="checkbox" name="apply" value="hireuo" defaultChecked={applyHere} className="size-5 shrink-0 accent-[#1746D1]" />
            Only jobs I can apply for on Hireuo
          </label>

          <button className="group inline-flex items-center justify-center gap-2 rounded-xl bg-[#1746D1] px-5 py-3 text-sm font-bold text-white shadow-xs transition hover:bg-[#1237a8] active:scale-[0.99] lg:col-span-3">
            Search jobs
            <ArrowRight
              size={16}
              aria-hidden="true"
              className="transition-transform group-hover:translate-x-0.5"
            />
          </button>
        </form>

        {error ? (
          <section
            role="alert"
            className="mt-8 rounded-2xl border border-[#F6D9C7] bg-[#FFF8F3] p-6 sm:p-8"
          >
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
              <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-[#FFEDDD] text-[#B45309]">
                <AlertTriangle size={22} aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-lg font-bold text-[#0B1B3D]">
                  We couldn&apos;t load jobs right now
                </h2>
                <p className="mt-1.5 text-sm leading-6 text-[#7A6248]">
                  Something went wrong on our side. Your next role is still
                  there. Try again in a moment.
                </p>
                <Link
                  href="/jobs"
                  className="mt-4 inline-flex h-10 items-center justify-center gap-2 rounded-full bg-[#1746D1] px-4 text-sm font-bold text-white transition hover:bg-[#1237A8]"
                >
                  Try again
                  <ArrowRight size={15} aria-hidden="true" />
                </Link>
              </div>
            </div>
          </section>
        ) : results.length ? (
          <>
            <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm font-semibold text-[#475569]">
                {total.toLocaleString("en")} open role{total === 1 ? "" : "s"}
                {query ? (
                  <span className="text-[#94A3B8]"> for “{query}”</span>
                ) : null}
                {country ? (
                  <span className="text-[#94A3B8]"> in {countryOptions.find((option) => option.code === country)?.name ?? country}</span>
                ) : null}
              </p>
              {hasFilters ? (
                <Link
                  href="/jobs"
                  className="text-xs font-bold text-[#1746D1] transition hover:underline"
                >
                  Clear all filters
                </Link>
              ) : null}
            </div>
            <div className="mt-4 grid gap-3.5 md:grid-cols-2 xl:grid-cols-3">
            {results.map((job) => (
              <Link
                key={job.id}
                href={`/jobs/${job.slug}`}
                className="flex h-full flex-col rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs transition duration-200 hover:-translate-y-0.5 hover:border-blue-200 hover:shadow-md sm:p-5"
              >
                <div className="flex items-center gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#EAF1FF] text-base font-extrabold text-[#1746D1]">
                    {job.company_name.charAt(0).toUpperCase()}
                  </span>

                  <div className="min-w-0">
                    <p className="flex items-center gap-1 text-xs font-bold uppercase tracking-wide text-[#94A3B8]">
                      <span className="truncate">{job.company_name}</span>
                      {job.badge_company_id && verified.has(job.badge_company_id) && <VerifiedBadge />}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] font-medium text-[#94A3B8]">
                      {formatJobLocation(job)}
                      {job.source_country ? (
                        <span className="ml-1 text-[10px] font-semibold text-[#1746D1] uppercase tracking-wider">
                          {job.source_country}
                        </span>
                      ) : null}
                    </p>
                  </div>

                  <span className="ml-auto shrink-0 rounded-full border border-blue-100 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-[#1746D1]">
                    {formatEmploymentType(job.employment_type)}
                  </span>
                </div>

                <h2 className="mt-3.5 text-base font-bold leading-6 text-[#0B1B3D]">
                  {job.title}
                </h2>

                <p className="mt-1.5 line-clamp-2 text-[13px] leading-6 text-[#475569]">
                  {job.description}
                </p>

                <p className="mt-auto pt-3.5 text-[11px] font-medium text-[#94A3B8]">
                  {job.on_hireuo && <span className="font-bold text-[#1746D1]">Apply on Hireuo · </span>}
                  {job.workplace_type
                    ? `${formatWorkplaceType(job.workplace_type)} · `
                    : ""}
                  Posted{" "}
                  {new Date(job.created_at).toLocaleDateString("en", {
                    dateStyle: "medium",
                  })}
                </p>
              </Link>
            ))}
            </div>
            {pages > 1 && (
              <nav aria-label="Pages" className="mt-6 flex items-center justify-center gap-4">
                {page > 1 && <Link href={pageLink(page - 1)} rel="prev" className={pageButton}><ArrowLeft size={16} aria-hidden="true" />Previous</Link>}
                <span className="text-sm font-semibold tabular-nums text-[#64748B]">Page {page} of {pages.toLocaleString("en")}</span>
                {page < pages && <Link href={pageLink(page + 1)} rel="next" className={pageButton}>Next<ArrowRight size={16} aria-hidden="true" /></Link>}
              </nav>
            )}
          </>
        ) : (
          <section className="mt-8 rounded-2xl border border-dashed border-[#CFDDF4] bg-white px-6 py-16 text-center">
            <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-[#EAF1FF] text-[#1746D1]">
              <BriefcaseBusiness size={24} aria-hidden="true" />
            </span>

            <h2 className="mt-4 text-xl font-bold tracking-[-0.02em] text-[#0B1B3D]">
              No matching roles found
            </h2>

            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[#64748B]">
              Try a different title or location, or check back soon for new
              opportunities.
            </p>

            {hasFilters ? (
              <Link
                href="/jobs"
                className="mt-5 inline-flex h-10 items-center justify-center rounded-full border border-[#DCE7FB] bg-white px-5 text-sm font-bold text-[#1746D1] transition hover:border-[#BDD1F5]"
              >
                Clear all filters
              </Link>
            ) : null}
          </section>
        )}

        <p className="mt-6 text-xs font-medium text-[#94A3B8]">
          Newest roles first · New opportunities are added every day
        </p>
        <BrowseLinks groups={[
          { title: "Jobs by category", links: toLinks(categoryLinks, "/jobs/category", 24) },
          { title: "Jobs by country", links: [...toLinks(countryLinks, "/jobs", 24), { href: "/jobs/remote", label: "Remote jobs" }] },
        ]} />
        {results.some((job) => job.source_provider === "headcountlabs") && <div className="mt-3"><JobDataCredit /></div>}
      </div>
    </main>
  );
}
