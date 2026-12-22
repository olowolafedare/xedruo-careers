import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq, gt, isNull, or, sql } from "drizzle-orm";
import { ArrowLeft, BriefcaseBusiness, ExternalLink, MapPin } from "lucide-react";

import { getDb } from "@/src/lib/db";
import {
  candidateProfiles,
  companies,
  hireuoJobCompatibility,
  jobs,
  jobProviderMappings,
  applications,
  savedJobs,
  countries,
} from "@/src/lib/db/schema";
import { getCurrentSession } from "@/src/lib/auth/session-store";
import { formatEmploymentType, formatJobLocation, formatWorkplaceType } from "@/src/lib/hireuo-jobs";
import ApplyButton from "@/src/app/(public)/jobs/[slug]/apply-button";
import SaveButton from "@/src/app/(public)/jobs/[slug]/save-button";
import CompatibilityBadge from "@/src/components/shared/compatibility-badge";
import { ExpandableText } from "./expandable-text";
import { generateJobPostingSchema } from "@/src/lib/seo/job-posting";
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
    company_logo: jobs.logoUrl,
    logo_url: jobs.logoUrl,
    country_code: countries.code,
    country_name: countries.name,
    source_country: sql<string>`${jobProviderMappings.rawPayload}->>'sourceCountry'`,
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
    ? await db.select({ onboardingCompleted: candidateProfiles.onboardingCompleted }).from(candidateProfiles).where(eq(candidateProfiles.accountId, current.account.id)).limit(1)
    : [];
  const canUseCandidateActions = !internal || candidateProfile?.onboardingCompleted;

  let compatibilityScore: number | null = null;
  if (internal && current?.account) {
    const [compat] = await db
      .select({ overallScore: hireuoJobCompatibility.overallScore })
      .from(hireuoJobCompatibility)
      .where(
        and(
          eq(hireuoJobCompatibility.accountId, current.account.id),
          eq(hireuoJobCompatibility.jobId, job.id),
          gt(hireuoJobCompatibility.expiresAt, new Date()),
        ),
      )
      .limit(1);
    compatibilityScore = compat?.overallScore ?? null;
  }


  const countryCode = job.country_code || "NG";

  const isHireuoOwned = !job.provider_id;
  const jobPostingSchema = isHireuoOwned ? generateJobPostingSchema({
    title: job.title,
    description: job.description,
    companyName: job.company_name,
    location: job.workplace_type === "remote" && job.remoteEligibleCountries?.length
      ? {
          type: "Place",
          address: {
            type: "PostalAddress",
            addressCountry: countryCode,
          },
          jobLocationType: "TELECOMMUTE",
          applicantLocationRequirements: (job.remoteEligibleCountries || []).map(c => ({
            type: "Country",
            name: c.toUpperCase(),
          })),
        }
      : {
          type: "Place",
          address: {
            type: "PostalAddress",
            addressCountry: countryCode,
          },
        },
    employmentType: job.employment_type,
    workplaceType: job.workplace_type,
    salaryMin: job.salaryMin ?? undefined,
    salaryMax: job.salaryMax ?? undefined,
    salaryCurrency: job.salaryCurrency ?? undefined,
    experienceLevel: job.experienceLevel ?? undefined,
    datePosted: job.published_at?.toISOString() || job.created_at.toISOString(),
    validThrough: job.expires_at?.toISOString() || new Date(job.created_at.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString(),
    jobId: job.id,
    originalUrl: job.originalJobUrl ?? undefined,
    applicationUrl: job.applicationUrl ?? undefined,
  }) : null;

  return <>
    {isHireuoOwned && jobPostingSchema && (
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jobPostingSchema) }}
      />
    )}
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
<div className="mt-4 grid gap-6 lg:grid-cols-[1fr_320px]">
            <article className="min-w-0 rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs sm:p-9 overflow-x-hidden">
              <div className="flex items-start gap-4 min-w-0">
                {job.company_logo && (
                  <img src={job.company_logo} alt={`${job.company_name || "Employer"} logo`} className="size-12 shrink-0 rounded-full object-cover border border-[#E2E8F0]" />
                )}
                {!job.company_logo && (
                  <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-blue-50 text-[#1746D1]">
                    <BriefcaseBusiness size={22} />
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <h1 className="text-2xl font-bold tracking-tight text-[#0B1B3D] sm:text-3xl break-words">{job.title}</h1>
                  <p className="mt-1.5 flex items-center gap-2 font-medium text-[#64748B] break-words">
                    {job.company_name || "Company not disclosed"}
                    {internal && current?.account && (
                      <CompatibilityBadge score={compatibilityScore} showLabel={compatibilityScore !== null} />
                    )}
                  </p>
                  <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-[#64748B]">
                    <span className="inline-flex items-center gap-1.5 break-words">
                      <MapPin size={15} className="shrink-0" />
                      <span className="break-words">{formatJobLocation({ location: job.location, workplace_type: job.workplace_type })}</span>
                    </span>
                    <span className="break-words">{formatEmploymentType(job.employment_type)}{job.workplace_type ? ` · ${formatWorkplaceType(job.workplace_type)}` : ""}</span>
                    {job.source_country && job.provider_id ? (
                      <span className="break-words inline-flex items-center gap-1 text-[11px] font-semibold text-[#1746D1] uppercase tracking-wider">
                        {job.source_country}
                      </span>
                    ) : null}
                    <span className="break-words">Posted {new Date(job.created_at).toLocaleDateString("en", { dateStyle: "medium" })}</span>
                  </p>
                </div>
              </div>
              <div className="mt-8 border-t border-[#E2E8F0] pt-6 min-w-0">
            <h2 className="text-lg font-bold text-[#0B1B3D]">About the role</h2>
            <ExpandableText text={job.description} className="mt-3" />
          </div>
          {job.responsibilities && (
            <div className="mt-8 border-t border-[#E2E8F0] pt-6 min-w-0">
              <h2 className="text-lg font-bold text-[#0B1B3D]">Responsibilities</h2>
              <ExpandableText text={job.responsibilities} className="mt-3" />
            </div>
          )}
          {job.requirements && (
            <div className="mt-8 border-t border-[#E2E8F0] pt-6 min-w-0">
              <h2 className="text-lg font-bold text-[#0B1B3D]">Requirements</h2>
              <ExpandableText text={job.requirements} className="mt-3" />
            </div>
          )}
        </article>
        <aside className="min-w-0 h-fit space-y-4 rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs overflow-x-hidden">
          <div className="min-w-0">
            <h2 className="font-bold text-[#0B1B3D] break-words">Interested in this role?</h2>
            <p className="mt-1.5 text-sm leading-6 text-[#64748B] break-words">Submit your application to let the hiring team know you&apos;re interested</p>
          </div>
          {canUseCandidateActions ? (
            <div className="space-y-3 min-w-0">
              {job.provider_id ? (
                <>
                  <a
                    href={whatjobsClient.buildApplyUrl(job.applicationUrl ?? job.originalJobUrl ?? `/jobs/${job.slug}`)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full rounded-xl bg-[#1746D1] px-5 py-3.5 text-sm font-bold text-white shadow-xs transition hover:bg-[#1237a8] break-words flex items-center justify-center gap-2"
                  >
                    Apply on WhatJobs
                    <ExternalLink size={16} />
                  </a>
                  <p className="text-xs text-[#64748B] break-words">
                    You&rsquo;ll be redirected to WhatJobs to complete your application.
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
      </div>
    </div>
  </>;
}
