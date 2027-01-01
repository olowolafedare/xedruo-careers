import Link from "next/link";
import { and, asc, count, desc, eq, gte, ilike, inArray, lte, or, sql, type SQL } from "drizzle-orm";
import { BriefcaseBusiness, MapPin } from "lucide-react";

import { requireUser } from "@/src/lib/auth/require-user";
import { VerifiedBadge } from "@/src/components/shared/verified-badge";
import { getVerifiedCompanyIds, jobBadgeCompanyId } from "@/src/lib/badges/store";
import { getOnHireuoCondition } from "@/src/lib/applications/route";
import { getDb } from "@/src/lib/db";
import { isOpenJob } from "@/src/lib/seo/job-pages";
import {
  applications,
  candidateProfiles,
  companies,
  companyMemberships,
  jobs,
  jobProviderMappings,
  savedJobs,
} from "@/src/lib/db/schema";
import { formatEmploymentType, formatJobLocation, formatSalary, formatWorkplaceType } from "@/src/lib/hireuo-jobs";
import { getJobCategories, jobInCategory } from "@/src/lib/job-categories-store";
import JobSearchForm from "./job-search-form";
import { JobDataCredit } from "@/src/features/jobs/components/job-data-credit";
import SaveButton from "@/src/app/(public)/jobs/[slug]/save-button";
import CompatibilityBadge from "@/src/components/shared/compatibility-badge";
import {
  buildJobInput,
  loadCandidateProfileForMatching,
  readSavedScores,
  scoreJobsInBackground,
} from "@/src/lib/ai/job-matching-service";
import { escapeRegex, getProfileSearchTerms } from "@/src/lib/ai/job-recommendations-pure";
import { createProfileMatcher, getLevelsForYears, type MatchPreferences } from "@/src/lib/ai/profile-match";

export const metadata = { title: "All Jobs | Xedruo Career" };
export const instant = false;

const PAGE_SIZE = 12;
/** The most relevant jobs are put in exact order of match. Whole pages only. */
const RANKED_JOBS = PAGE_SIZE * 20;
/** Enough of a job's text to find skills in, without loading every full advert. */
const RANKING_TEXT_LENGTH = 2500;
const sortLabels = { best: "Best match", newest: "Newest", oldest: "Oldest", salary_high: "Highest salary", salary_low: "Lowest salary" };
const employmentTypes = ["full_time", "part_time", "contract", "internship", "temporary", "freelance"] as const;
const experienceLevels = ["entry", "junior", "mid", "senior", "lead", "executive"] as const;
const workplaceTypes = ["remote", "hybrid", "onsite"] as const;

function escapeLike(value: string) {
  return value.replace(/[\\%_]/g, "\\$&");
}

/**
 * Close to the match in profile-match.ts, but worked out in the database so that
 * the best jobs are found among all of them.
 */
function getRelevance(
  { roles, skills }: { roles: string[]; skills: string[] },
  yearsExperience: number | null,
  preferences: MatchPreferences,
) {
  const sum = (parts: SQL[]) => (parts.length ? sql.join(parts, sql` + `) : sql`0`);
  const text = sql`(${jobs.title} || ' ' || COALESCE(${jobs.requirements}, '') || ' ' || ${jobs.description})`;
  const wholeWord = (word: string) => `(^|[^[:alnum:]])${escapeRegex(word)}([^[:alnum:]]|$)`;

  const inRole = roles.length
    ? sql`CASE WHEN ${jobs.title} ~* ${`\\m(${roles.map(escapeRegex).join("|")})`} THEN 55 ELSE 0 END`
    : sql`0`;
  const skillHits = sum(skills.map((skill) => sql`CASE WHEN ${text} ~* ${wholeWord(skill)} THEN 1 ELSE 0 END`));
  const inSkills = sql`45.0 * LEAST(${skillHits}, 5) / ${sql.raw(String(Math.min(Math.max(skills.length, 1), 5)))}`;

  const details: SQL[] = [];
  const levels = getLevelsForYears(yearsExperience);
  if (levels.length) {
    details.push(sql`CASE WHEN ${jobs.experienceLevel} IS NULL OR ${inArray(jobs.experienceLevel, levels)} THEN 0.15 ELSE 0 END`);
  }
  const place = preferences.state?.trim() || preferences.country?.trim();
  if (place) {
    details.push(sql`CASE WHEN ${jobs.workplaceType} = 'remote' OR strpos(lower(${jobs.location}), ${place.toLowerCase()}) > 0 THEN 0.075 ELSE 0 END`);
  }
  const workplace = workplaceTypes.find((value) => value === preferences.workplacePreference);
  if (workplace) details.push(sql`CASE WHEN ${eq(jobs.workplaceType, workplace)} THEN 0.075 ELSE 0 END`);

  return sql`((${inRole} + ${inSkills}) * (0.7 + ${sum(details)}))`;
}

export default async function CandidateJobsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ page: pageParam, ...rawParams }, { account }] = await Promise.all([
    searchParams,
    requireUser("/candidate/jobs"),
  ]);
  const params = Object.fromEntries(
    Object.entries(rawParams).map(([key, value]) => [key, Array.isArray(value) ? value[0] : value]),
  );
  const query = params.q?.trim().slice(0, 100) ?? "";
  const location = params.location?.trim().slice(0, 100) ?? "";
  const type = employmentTypes.includes(params.type as (typeof employmentTypes)[number]) ? params.type! : "";
  const workplace = workplaceTypes.includes(params.workplace as (typeof workplaceTypes)[number]) ? params.workplace! : "";
  const experience = experienceLevels.includes(params.experience as (typeof experienceLevels)[number]) ? params.experience! : "";
  const requestedCategoryId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(params.category ?? "") ? params.category! : "";
  const applyHere = params.apply === "hireuo";
  const salaryMin = /^\d+$/.test(params.salaryMin ?? "") ? Number(params.salaryMin) : undefined;
  const salaryMax = /^\d+$/.test(params.salaryMax ?? "") ? Number(params.salaryMax) : undefined;
  const requestedPage = Number(pageParam);
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? Math.min(requestedPage, 10_000) : 1;
  const db = getDb();

  const [categories, candidateProfile, recruiterMembership, profileForMatch] = await Promise.all([
    getJobCategories(),
    db.select({
      onboardingCompleted: candidateProfiles.onboardingCompleted,
      state: candidateProfiles.state,
      country: candidateProfiles.country,
      workplacePreference: candidateProfiles.workplacePreference,
    }).from(candidateProfiles).where(eq(candidateProfiles.accountId, account.id)).limit(1),
    db.select({ id: companyMemberships.id }).from(companyMemberships).where(and(eq(companyMemberships.accountId, account.id), eq(companyMemberships.status, "active"))).limit(1),
    loadCandidateProfileForMatching(account.id),
  ]);
  const getEstimate = createProfileMatcher(profileForMatch, candidateProfile[0]);
  const sortOptions = Object.entries(sortLabels)
    .filter(([value]) => value !== "best" || getEstimate)
    .map(([value, label]) => ({ value, label }));
  const sort = sortOptions.some(({ value }) => value === params.sort) ? params.sort! : sortOptions[0].value;

  const category = categories.find(({ id }) => id === requestedCategoryId);
  const categoryId = category?.id ?? "";

  if (!candidateProfile.length && recruiterMembership.length) {
    const { redirect } = await import("next/navigation");
    redirect("/recruiter/dashboard");
  }

  const onHireuo = await getOnHireuoCondition();
  const conditions = [isOpenJob()];
  if (applyHere) conditions.push(onHireuo);
  if (query) {
    conditions.push(or(
      ilike(jobs.title, `%${escapeLike(query)}%`),
      ilike(jobs.description, `%${escapeLike(query)}%`),
      ilike(jobs.requirements, `%${escapeLike(query)}%`),
      ilike(jobs.companyName, `%${escapeLike(query)}%`),
      ilike(companies.name, `%${escapeLike(query)}%`),
    )!);
  }
  if (location) conditions.push(ilike(jobs.location, `%${escapeLike(location)}%`));
  if (type) conditions.push(eq(jobs.employmentType, type as (typeof employmentTypes)[number]));
  if (workplace) conditions.push(eq(jobs.workplaceType, workplace as (typeof workplaceTypes)[number]));
  if (experience) conditions.push(eq(jobs.experienceLevel, experience as (typeof experienceLevels)[number]));
  if (salaryMin !== undefined) conditions.push(gte(jobs.salaryMax, salaryMin));
  if (salaryMax !== undefined) conditions.push(lte(jobs.salaryMin, salaryMax));
  if (category) conditions.push(jobInCategory(category));

  const terms = getProfileSearchTerms(profileForMatch);
  const orderBy = sort === "best" ? desc(getRelevance(terms, profileForMatch?.yearsExperience ?? null, candidateProfile[0] ?? {}))
    : sort === "oldest" ? asc(jobs.createdAt)
      : sort === "salary_high" ? sql`${jobs.salaryMax} DESC NULLS LAST`
        : sort === "salary_low" ? sql`${jobs.salaryMin} ASC NULLS LAST`
          : desc(jobs.createdAt);
  const order = [orderBy, desc(jobs.createdAt), desc(jobs.id)];
  const [totalRow] = await db.select({ total: count() }).from(jobs).leftJoin(companies, eq(jobs.companyId, companies.id)).where(and(...conditions));
  const total = totalRow?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const offset = (currentPage - 1) * PAGE_SIZE;

  // The database finds the closest jobs, then the exact match puts them in order.
  let rankedIds: string[] | null = null;
  if (sort === "best" && getEstimate && offset < RANKED_JOBS) {
    const closest = await db.select({
      id: jobs.id,
      title: jobs.title,
      description: sql<string | null>`left(${jobs.description}, ${RANKING_TEXT_LENGTH})`,
      requirements: sql<string | null>`left(${jobs.requirements}, ${RANKING_TEXT_LENGTH})`,
      location: jobs.location,
      workplaceType: jobs.workplaceType,
      experienceLevel: jobs.experienceLevel,
    }).from(jobs).leftJoin(companies, eq(jobs.companyId, companies.id)).where(and(...conditions)).orderBy(...order).limit(RANKED_JOBS);
    const aiScores = await readSavedScores(account.id, closest.map(({ id }) => id));
    rankedIds = closest
      .map((job) => ({ id: job.id, score: aiScores.get(job.id) ?? getEstimate(job) }))
      .sort((a, b) => b.score - a.score)
      .slice(offset, offset + PAGE_SIZE)
      .map(({ id }) => id);
  }

  const pageQuery = db.select({ id: jobs.id, slug: jobs.slug, title: jobs.title, description: jobs.description, requirements: jobs.requirements, location: jobs.location, employmentType: jobs.employmentType, workplaceType: jobs.workplaceType, experienceLevel: jobs.experienceLevel, salaryMin: jobs.salaryMin, salaryMax: jobs.salaryMax, salaryCurrency: jobs.salaryCurrency, createdAt: jobs.createdAt, companyName: sql<string>`COALESCE(${jobs.companyName}, ${companies.name})`, badgeCompanyId: jobBadgeCompanyId, sourceCountry: sql<string | null>`${jobProviderMappings.rawPayload}->>'sourceCountry'`, sourceProvider: sql<string | null>`${jobProviderMappings.rawPayload}->>'sourceProvider'`, providerId: jobs.providerId, onHireuo })
    .from(jobs).leftJoin(companies, eq(jobs.companyId, companies.id)).leftJoin(jobProviderMappings, and(eq(jobProviderMappings.providerId, jobs.providerId), eq(jobProviderMappings.externalJobId, jobs.externalJobId)));
  const results = rankedIds
    ? rankedIds.length ? await pageQuery.where(inArray(jobs.id, rankedIds)) : []
    : await pageQuery.where(and(...conditions)).orderBy(...order).limit(PAGE_SIZE).offset(offset);

  const resultIds = results.map((job) => job.id);
  const verified = await getVerifiedCompanyIds(results.map((job) => job.badgeCompanyId));
  const matchByJob = new Map<string, number>();
  if (getEstimate && profileForMatch) {
    const aiScores = await readSavedScores(account.id, resultIds);
    for (const job of results) matchByJob.set(job.id, aiScores.get(job.id) ?? getEstimate(job));
    scoreJobsInBackground({
      accountId: account.id,
      jobs: results.filter(({ id }) => !aiScores.has(id)).map(buildJobInput),
      candidateProfile: profileForMatch,
    });
  }
  if (rankedIds) results.sort((a, b) => matchByJob.get(b.id)! - matchByJob.get(a.id)! || rankedIds.indexOf(a.id) - rankedIds.indexOf(b.id));

  let savedJobsForPage: { jobId: string }[] = [];
  let applicationsForPage: { jobId: string; status: string }[] = [];
  if (resultIds.length && candidateProfile[0]?.onboardingCompleted) {
    [savedJobsForPage, applicationsForPage] = await Promise.all([
      db.select({ jobId: savedJobs.jobId }).from(savedJobs).where(and(eq(savedJobs.accountId, account.id), inArray(savedJobs.jobId, resultIds))),
      db.select({ jobId: applications.jobId, status: applications.status }).from(applications).where(and(eq(applications.candidateAccountId, account.id), inArray(applications.jobId, resultIds))),
    ]);
  }
  const savedIds = new Set(savedJobsForPage.map(({ jobId }) => jobId));
  const applicationByJob = new Map(applicationsForPage.map(({ jobId, status }) => [jobId, status]));
  const queryString = (nextPage: number) => {
    const next = new URLSearchParams();
    for (const [key, value] of Object.entries({ q: query, location, type, workplace, experience, category: categoryId, salaryMin: params.salaryMin ?? "", salaryMax: params.salaryMax ?? "", apply: applyHere ? "hireuo" : "", sort })) {
      if (value) next.set(key, value);
    }
    next.set("page", String(nextPage));
    return `/candidate/jobs?${next.toString()}`;
  };
  const backTo = `${queryString(currentPage)}`;

  return (
    <div className="space-y-7">
      <header>
        <p className="text-xs font-bold uppercase tracking-wider text-[#1746D1]">DISCOVER OPPORTUNITIES</p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-[#0B1B3D]">Jobs workspace</h1>
        <p className="mt-1.5 text-sm leading-6 text-[#64748B]">Discover opportunities and manage your recruitment activity in one place</p>
      </header>

      <JobSearchForm
        key={JSON.stringify([query, location, workplace, categoryId, type, experience, sort, applyHere])}
        values={{ q: query, location, workplace, category: categoryId, type, experience, sort, applyHere }}
        categories={categories}
        workplaceTypes={workplaceTypes.map((value) => ({ value, label: formatWorkplaceType(value) }))}
        employmentTypes={employmentTypes.map((value) => ({ value, label: formatEmploymentType(value) }))}
        sortOptions={sortOptions}
        experienceLevels={experienceLevels.map((value) => ({ value, label: value[0].toUpperCase() + value.slice(1) }))}
      />

      {!getEstimate && (
        <section className="rounded-2xl border border-blue-200 bg-blue-50/70 p-5">
          <h2 className="font-bold text-[#0B1B3D]">See how well each job matches you</h2>
          <p className="mt-1 text-sm leading-6 text-[#475569]">Upload your CV, or add your job title and skills, and every job will show your match from 1% to 100%</p>
          <Link href="/candidate/profile" className="mt-3 inline-flex min-h-11 items-center rounded-xl bg-[#1746D1] px-4 text-sm font-bold text-white transition hover:bg-[#1237a8]">Complete my profile</Link>
        </section>
      )}

      <div className="flex items-center justify-between gap-4 text-sm text-[#64748B]"><p>{total} {total === 1 ? "job" : "jobs"} found{sort === "best" ? ", best match first" : ""}</p><span>{currentPage} / {totalPages}</span></div>
      {results.length ? (
        <section className="space-y-3.5" aria-label="Job results">
          {results.map((job) => {
            const detailHref = `/candidate/jobs/${job.slug}?returnTo=${encodeURIComponent(backTo)}`;
            const applicationStatus = applicationByJob.get(job.id);
            return (
              <article key={job.id} className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs transition duration-200 hover:-translate-y-0.5 hover:border-blue-200 hover:shadow-md sm:p-6">
                <div className="flex flex-col justify-between gap-4 sm:flex-row">
                  <Link href={detailHref} className="min-w-0 flex-1">
                    <div className="flex items-start gap-3.5">
                      <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-blue-50 text-[#1746D1]">
                        <BriefcaseBusiness size={20} />
                      </span>
                      <div className="min-w-0">
                        <h2 className="text-lg font-bold text-[#0B1B3D] hover:text-[#1746D1]">{job.title}</h2>
                        <div className="mt-1.5 flex flex-wrap items-center gap-2">
                          <p className="text-sm font-medium text-[#64748B]">{job.companyName}{job.badgeCompanyId && verified.has(job.badgeCompanyId) && <VerifiedBadge className="ml-1" />}</p>
                          {matchByJob.has(job.id) && <CompatibilityBadge score={matchByJob.get(job.id)!} />}
                        </div>
                      </div>
                    </div>
                    <p className="mt-4 line-clamp-2 text-sm leading-6 text-[#475569]">{job.description}</p>
                    <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-xs text-[#94A3B8]">
                      <span className="inline-flex items-center gap-1"><MapPin size={13} />{formatJobLocation({ location: job.location, workplace_type: job.workplaceType })}</span>
                      {job.onHireuo && <span className="font-bold text-[#1746D1]">Apply on Hireuo</span>}
                      <span>{formatEmploymentType(job.employmentType)}</span>
                      <span>{formatWorkplaceType(job.workplaceType)}</span>
                      {job.experienceLevel && <span>{job.experienceLevel} level</span>}
                      <span>{formatSalary(job.salaryMin, job.salaryMax, job.salaryCurrency)}</span>
                      <span>Posted {job.createdAt.toLocaleDateString("en", { dateStyle: "medium" })}</span>
                      {job.sourceCountry && job.providerId && (
                        <span className="break-words inline-flex items-center gap-1 text-[11px] font-semibold text-[#1746D1] uppercase tracking-wider">
                          {job.sourceCountry}
                        </span>
                      )}
                    </div>
                  </Link>
                  <div className="flex shrink-0 flex-row gap-2 sm:w-40 sm:flex-col">
                    {candidateProfile[0]?.onboardingCompleted && (applicationStatus ? (
                      <Link href="/candidate/applications" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-center text-sm font-semibold text-emerald-800">
                        {applicationStatus === "submitted" ? "Applied" : applicationStatus.replaceAll("_", " ")}
                      </Link>
                    ) : (
                      <Link href={detailHref} className="rounded-xl bg-[#1746D1] px-4 py-2.5 text-center text-sm font-bold text-white shadow-xs transition hover:bg-[#1237a8]">
                        {job.onHireuo ? "View and apply" : "View job"}
                      </Link>
                    ))}
                    {candidateProfile[0]?.onboardingCompleted && <SaveButton jobId={job.id} initiallySaved={savedIds.has(job.id)} returnTo={detailHref} compact />}
                    {!candidateProfile[0]?.onboardingCompleted && (
                      <Link href={`/applicant?next=${encodeURIComponent(detailHref)}`} className="rounded-xl bg-blue-50 px-4 py-2.5 text-center text-xs font-bold text-[#1746D1] hover:bg-blue-100">
                        Complete profile to apply
                      </Link>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      ) : (
        <section className="rounded-2xl border border-dashed border-[#E2E8F0] bg-white p-10 text-center">
          <h2 className="font-bold text-[#0B1B3D]">No matching jobs found</h2>
          <p className="mt-2 text-sm text-[#64748B]">Try broadening your search or changing the filters</p>
        </section>
      )}

      {totalPages > 1 && (
        <nav aria-label="Job results pages" className="flex items-center justify-between rounded-2xl border border-[#E2E8F0] bg-white px-5 py-4 text-sm">
          {currentPage > 1 ? <Link href={queryString(currentPage - 1)} className="font-bold text-[#1746D1] hover:underline">Previous</Link> : <span className="text-[#94A3B8]">Previous</span>}
          <span className="text-[#64748B]">Page {currentPage} of {totalPages}</span>
          {currentPage < totalPages ? <Link href={queryString(currentPage + 1)} className="font-bold text-[#1746D1] hover:underline">Next</Link> : <span className="text-[#94A3B8]">Next</span>}
        </nav>
      )}
      {results.some(({ sourceProvider }) => sourceProvider === "headcountlabs") && <JobDataCredit />}
    </div>
  );
}
