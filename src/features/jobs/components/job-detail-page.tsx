import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq, gt, isNull, or, sql } from "drizzle-orm";
import { ArrowLeft, Banknote, BriefcaseBusiness, Clock, ExternalLink, House, MapPin, TrendingUp, type LucideIcon } from "lucide-react";

import { getDb } from "@/src/lib/db";
import {
  candidateProfiles,
  companies,
  jobs,
  jobProviderMappings,
  applications,
  savedJobs,
  countries,
} from "@/src/lib/db/schema";
import { VerifiedBadge } from "@/src/components/shared/verified-badge";
import { getVerifiedCompanyIds, jobBadgeCompanyId } from "@/src/lib/badges/store";
import { getCurrentSession } from "@/src/lib/auth/session-store";
import { formatEmploymentType, formatJobPlace, formatSalary, formatWorkplaceType } from "@/src/lib/hireuo-jobs";
import ApplyButton from "@/src/app/(public)/jobs/[slug]/apply-button";
import SaveButton from "@/src/app/(public)/jobs/[slug]/save-button";
import CompatibilityBadge from "@/src/components/shared/compatibility-badge";
import { loadCandidateProfileForMatching, readSavedScores } from "@/src/lib/ai/job-matching-service";
import { createProfileMatcher } from "@/src/lib/ai/profile-match";
import { ExpandableText } from "./expandable-text";
import { JobDataCredit } from "./job-data-credit";
import { getEmployerName } from "@/src/lib/seo/job-meta";
import { getActiveCountries, getCategoryOfTitle, SITE_URL } from "@/src/lib/seo/job-pages";
import { generateBreadcrumbSchema, generateJobPostingSchema, toDescriptionHtml } from "@/src/lib/seo/job-posting";
import { JsonLd } from "@/src/lib/seo/json-ld";
import { resolvePlace } from "@/src/lib/seo/places";
import { BrowseLinks } from "./job-landing";
import { whatjobsClient } from "@/src/lib/integrations/whatjobs/client";

export default async function JobDetailPage({
  params,
  searchParams,
  internal = false,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ apply?: string; returnTo?: string }>;
  internal?: boolean;
}) {
  const [{ slug }, search] = await Promise.all([params, searchParams]);
  const { apply, returnTo: requestedReturnTo } = search;
  const backTo = internal && requestedReturnTo?.startsWith("/candidate/jobs") && !requestedReturnTo.startsWith("//")
    ? requestedReturnTo
    : internal ? "/candidate/jobs" : "/jobs";
  const isId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(slug);
  const db = getDb();
  const [job] = await db.select({
    id: jobs.id,
    slug: jobs.slug,
    title: jobs.title,
    description: jobs.description,
    requirements: jobs.requirements,
    responsibilities: jobs.responsibilities,
    location: jobs.location,
    cityId: jobs.cityId,
    stateId: jobs.stateId,
    countryId: jobs.countryId,
    employment_type: jobs.employmentType,
    workplace_type: jobs.workplaceType,
    salaryMin: jobs.salaryMin,
    salaryMax: jobs.salaryMax,
    salaryCurrency: jobs.salaryCurrency,
    experienceLevel: jobs.experienceLevel,
    status: jobs.status,
    created_at: jobs.createdAt,
    published_at: jobs.publishedAt,
    expires_at: jobs.expiresAt,
    originalJobUrl: jobs.originalJobUrl,
    applicationUrl: jobs.applicationUrl,
    provider_id: jobs.providerId,
    remoteEligibleCountries: jobs.remoteEligibleCountries,
    company_name: sql<string>`COALESCE(${jobs.companyName}, ${companies.name})`,
    badge_company_id: jobBadgeCompanyId,
    company_logo: jobs.logoUrl,
    logo_url: jobs.logoUrl,
    company_slug: companies.slug,
    company_website: sql<string | null>`CASE WHEN ${jobs.companyName} IS NULL OR ${jobs.companyName} = ${companies.name} THEN ${companies.website} END`,
    company_is_public: sql<boolean>`${companies.verificationStatus} NOT IN ('suspended', 'rejected') AND (${jobs.companyName} IS NULL OR ${jobs.companyName} = ${companies.name})`,
    country_code: countries.code,
    country_name: countries.name,
    source_country: sql<string>`${jobProviderMappings.rawPayload}->>'sourceCountry'`,
    source_provider: sql<string | null>`${jobProviderMappings.rawPayload}->>'sourceProvider'`,
    source_credit: sql<{ text: string; link: string | null } | null>`${jobProviderMappings.rawPayload}->'attribution'`,
  }).from(jobs)
    .leftJoin(companies, eq(jobs.companyId, companies.id))
    .leftJoin(countries, eq(jobs.countryId, countries.id))
    .leftJoin(jobProviderMappings, and(
      eq(jobProviderMappings.providerId, jobs.providerId),
      eq(jobProviderMappings.externalJobId, jobs.externalJobId),
    ))
    .where(and(
    isId ? eq(jobs.id, slug) : eq(jobs.slug, slug),
    eq(jobs.status, "published"),
    or(isNull(jobs.expiresAt), gt(jobs.expiresAt, new Date())),
  )).limit(1);

  if (!job) notFound();
  const isVerified = (await getVerifiedCompanyIds([job.badge_company_id])).size > 0;
  const current = await getCurrentSession();
  let applied = false;
  let saved = false;
  if (current?.account) {
    const [application, savedJob] = await Promise.all([
      db.select({ id: applications.id }).from(applications).where(and(eq(applications.jobId, job.id), eq(applications.candidateAccountId, current.account.id))).limit(1),
      db.select({ id: savedJobs.id }).from(savedJobs).where(and(eq(savedJobs.jobId, job.id), eq(savedJobs.accountId, current.account.id))).limit(1),
    ]);
    applied = application.length > 0;
    saved = savedJob.length > 0;
  }
  const internalDetail = `/candidate/jobs/${job.slug}?returnTo=${encodeURIComponent(backTo)}`;
  const actionReturnTo = internal ? `${internalDetail}&apply=1` : `/jobs/${job.slug}?apply=1`;
  const [candidateProfile] = internal && current?.account
    ? await db.select({
        onboardingCompleted: candidateProfiles.onboardingCompleted,
        state: candidateProfiles.state,
        country: candidateProfiles.country,
        workplacePreference: candidateProfiles.workplacePreference,
      }).from(candidateProfiles).where(eq(candidateProfiles.accountId, current.account.id)).limit(1)
    : [];
  const canUseCandidateActions = !internal || candidateProfile?.onboardingCompleted;

  let compatibilityScore: number | null = null;
  if (internal && current?.account) {
    const [aiScores, profileForMatch] = await Promise.all([
      readSavedScores(current.account.id, [job.id]),
      loadCandidateProfileForMatching(current.account.id),
    ]);
    const estimate = createProfileMatcher(profileForMatch, candidateProfile);
    compatibilityScore = aiScores.get(job.id) ?? estimate?.({ ...job, workplaceType: job.workplace_type }) ?? null;
  }

  const facts: { label: string; value: string; icon: LucideIcon; wide?: boolean }[] = [
    { label: "Location", value: formatJobPlace(job.location, job.country_name ?? job.source_country), icon: MapPin, wide: true },
    { label: "Salary", value: formatSalary(job.salaryMin, job.salaryMax, job.salaryCurrency), icon: Banknote, wide: true },
    { label: "Work type", value: formatWorkplaceType(job.workplace_type), icon: House },
    { label: "Job type", value: formatEmploymentType(job.employment_type), icon: Clock },
    ...(job.experienceLevel
      ? [{ label: "Experience", value: job.experienceLevel[0].toUpperCase() + job.experienceLevel.slice(1), icon: TrendingUp }]
      : []),
  ];

  const isHireuoOwned = !job.provider_id;
  const isHeadcountJob = job.source_provider === "headcountlabs";
  const activeCountries = internal ? [] : await getActiveCountries();
  const place = resolvePlace({ countryCode: job.country_code ?? (/^[a-z]{2}$/i.test(job.source_country ?? "") ? job.source_country : null), location: job.location, currency: job.salaryCurrency }, activeCountries);
  const country = activeCountries.find(({ code }) => code.toUpperCase() === place?.countryCode);
  const category = getCategoryOfTitle(job.title);
  const employer = getEmployerName(job.company_name);
  const remoteCountries = (job.remoteEligibleCountries ?? []).flatMap((value) => activeCountries.find(({ code, slug }) => slug === value || code.toLowerCase() === value.toLowerCase())?.name ?? []);

  // Google must be told the real employer and country. When one isn't known, the job
  // is left out of its job search instead of being listed with a wrong one.
  const isRemote = job.workplace_type === "remote";
  const jobPostingSchema = !internal && isHireuoOwned && employer && place ? generateJobPostingSchema({
    title: job.title,
    description: toDescriptionHtml([
      { text: job.description },
      { title: "Responsibilities", text: job.responsibilities },
      { title: "Requirements", text: job.requirements },
    ]),
    companyName: employer,
    companyUrl: job.company_website ?? undefined,
    companyLogo: job.company_logo ?? undefined,
    location: isRemote
      ? {
          type: "Place",
          address: { type: "PostalAddress", addressCountry: place.countryCode },
          jobLocationType: "TELECOMMUTE",
          applicantLocationRequirements: (remoteCountries.length ? remoteCountries : [country?.name ?? place.countryCode]).map((name) => ({ type: "Country", name })),
        }
      : {
          type: "Place",
          address: {
            type: "PostalAddress",
            addressLocality: place.city?.name ?? job.location ?? undefined,
            addressCountry: place.countryCode,
          },
        },
    employmentType: job.employment_type,
    workplaceType: job.workplace_type,
    datePosted: (job.published_at ?? job.created_at).toISOString(),
    validThrough: job.expires_at?.toISOString(),
    jobId: job.id,
  }) : null;

  const trail = [
    { name: "All jobs", url: `${SITE_URL}/jobs` },
    ...(country ? [{ name: `Jobs in ${country.name}`, url: `${SITE_URL}/jobs/${country.slug}` }] : []),
    { name: job.title, url: `${SITE_URL}/jobs/${job.slug}` },
  ];
  const moreJobs = [
    ...(category ? [{ href: `/jobs/category/${category.slug}`, label: `${category.name} jobs` }] : []),
    ...(country ? [{ href: `/jobs/${country.slug}`, label: `Jobs in ${country.name}` }] : []),
    ...(isRemote ? [{ href: "/jobs/remote", label: "Remote jobs" }] : []),
    ...(employer && isHireuoOwned && job.company_slug && job.company_is_public ? [{ href: `/companies/${job.company_slug}`, label: `About ${employer}` }] : []),
  ];

  return <>
    {jobPostingSchema && <JsonLd data={jobPostingSchema} />}
    {!internal && <JsonLd data={generateBreadcrumbSchema(trail)} />}
    {!internal && (
      <header className="border-b border-[#E2E8F0] bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4 sm:px-8">
          <Link href="/" className="flex items-center gap-2">
            <span className="grid size-9 place-items-center rounded-xl bg-[#1746D1] text-base font-black text-white">
              x
            </span>
            <span className="text-lg font-black tracking-tight text-[#0B1B3D]">
              xedruo <span className="font-semibold text-[#1746D1]">career</span>
            </span>
          </Link>
          <Link href="/account" className="text-sm font-bold text-[#1746D1] hover:underline">
            Sign in
          </Link>
        </div>
      </header>
    )}
    <div className={internal ? "space-y-6 overflow-x-hidden" : "mx-auto max-w-6xl px-5 py-8 sm:px-8 overflow-x-hidden"}>
      <Link href={backTo} className="inline-flex items-center gap-2 text-sm font-semibold text-[#64748B] transition hover:text-[#1746D1]">
        <ArrowLeft size={16} /> All jobs
      </Link>
      <div className="mt-4 grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <header className="min-w-0 rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs sm:p-8 lg:col-start-1">
          <div className="flex items-center gap-3">
            {job.company_logo ? (
              <img src={job.company_logo} alt={`${job.company_name || "Employer"} logo`} className="size-12 shrink-0 rounded-xl border border-[#E2E8F0] object-cover" />
            ) : (
              <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-blue-50 text-[#1746D1]">
                <BriefcaseBusiness size={22} aria-hidden="true" />
              </span>
            )}
            <div className="min-w-0">
              <p className="break-words font-semibold leading-snug text-[#0B1B3D]">{job.company_name || "Company not disclosed"}{isVerified && <VerifiedBadge className="ml-1.5" />}</p>
              <p className="mt-0.5 text-[13px] text-[#64748B]">Posted {new Date(job.created_at).toLocaleDateString("en", { dateStyle: "medium" })}</p>
            </div>
          </div>
          <h1 className="mt-5 text-balance break-words text-[26px] font-extrabold leading-[1.2] tracking-tight text-[#0B1B3D] sm:text-[32px]">{job.title}</h1>
          {internal && compatibilityScore !== null && <div className="mt-3"><CompatibilityBadge score={compatibilityScore} /></div>}
          <dl className="mt-6 grid grid-cols-2 gap-x-4 gap-y-5 border-t border-[#E2E8F0] pt-5">
            {facts.map(({ label, value, icon: Icon, wide }) => (
              <div key={label} className={`flex min-w-0 items-start gap-2.5 ${wide ? "col-span-2 sm:col-span-1" : ""}`}>
                <Icon size={18} className="mt-0.5 shrink-0 text-[#1746D1]" aria-hidden="true" />
                <div className="min-w-0">
                  <dt className="text-[13px] text-[#64748B]">{label}</dt>
                  <dd className="mt-0.5 break-words text-[15px] font-semibold leading-snug text-[#0B1B3D]">{value}</dd>
                </div>
              </div>
            ))}
          </dl>
        </header>
        <aside className="h-fit min-w-0 space-y-4 rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs sm:p-6 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <div className="min-w-0">
            <h2 className="font-bold text-[#0B1B3D] break-words">Interested in this role?</h2>
            <p className="mt-1.5 text-sm leading-6 text-[#64748B] break-words">Submit your application to let the hiring team know you&apos;re interested</p>
          </div>
          {canUseCandidateActions ? (
            <div className="space-y-3 min-w-0">
              {job.provider_id ? (
                <>
                  <a
                    href={isHeadcountJob
                      ? job.applicationUrl ?? job.originalJobUrl ?? `/jobs/${job.slug}`
                      : whatjobsClient.buildApplyUrl(job.applicationUrl ?? job.originalJobUrl ?? `/jobs/${job.slug}`)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full rounded-xl bg-[#1746D1] px-5 py-3.5 text-sm font-bold text-white shadow-xs transition hover:bg-[#1237a8] break-words flex items-center justify-center gap-2"
                  >
                    {isHeadcountJob ? "Apply on original site" : "Apply on WhatJobs"}
                    <ExternalLink size={16} />
                  </a>
                  <p className="text-xs text-[#64748B] break-words">
                    {isHeadcountJob
                      ? "This opens the original advert, where you can read the full description and apply"
                      : "You’ll be redirected to WhatJobs to complete your application."}
                  </p>
                </>
              ) : (
                <ApplyButton jobId={job.id} jobSlug={job.slug} applied={applied} applyOnLoad={apply === "1"} returnTo={actionReturnTo} />
              )}
              <SaveButton jobId={job.id} initiallySaved={saved} returnTo={internal ? internalDetail : "/applicant"} />
            </div>
          ) : (
            <Link href={`/applicant?next=${encodeURIComponent(internalDetail)}`} className="block rounded-xl bg-blue-50 px-4 py-3 text-center text-sm font-bold text-[#1746D1] transition hover:bg-blue-100 break-words">
              Complete your candidate profile to apply
            </Link>
          )}
          <p className="text-xs leading-5 text-[#94A3B8] break-words">Track your application from your candidate workspace</p>
        </aside>
        <article className="min-w-0 space-y-7 rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs sm:p-8 lg:col-start-1">
          <section>
            <h2 className="text-lg font-bold text-[#0B1B3D]">About the role</h2>
            <ExpandableText text={job.description} className="mt-3" />
          </section>
          {job.responsibilities && (
            <section className="border-t border-[#E2E8F0] pt-6">
              <h2 className="text-lg font-bold text-[#0B1B3D]">Responsibilities</h2>
              <ExpandableText text={job.responsibilities} className="mt-3" />
            </section>
          )}
          {job.requirements && (
            <section className="border-t border-[#E2E8F0] pt-6">
              <h2 className="text-lg font-bold text-[#0B1B3D]">Requirements</h2>
              <ExpandableText text={job.requirements} className="mt-3" />
            </section>
          )}
          {isHeadcountJob && <div className="border-t border-[#E2E8F0] pt-6"><JobDataCredit source={job.source_credit} /></div>}
        </article>
      </div>
      {!internal && <BrowseLinks groups={[{ title: "More jobs like this", links: moreJobs }]} />}
    </div>
  </>;
}
