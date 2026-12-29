import Link from "next/link";
import { Bookmark, MapPin } from "lucide-react";
import { and, desc, eq, sql } from "drizzle-orm";

import { CompanyMark } from "@/src/components/candidate/company-mark";
import { EmptyState } from "@/src/components/candidate/empty-state";
import { PageHeader } from "@/src/components/candidate/page-header";
import { ScoreRing } from "@/src/app/candidate/dashboard/score-ring";
import { loadCandidateProfileForMatching, readSavedScores } from "@/src/lib/ai/job-matching-service";
import { createProfileMatcher } from "@/src/lib/ai/profile-match";
import { RemoveButton } from "./remove-button";
import { requireUser } from "@/src/lib/auth/require-user";
import { getDb } from "@/src/lib/db";
import { applications, candidateProfiles, companies, jobs, savedJobs } from "@/src/lib/db/schema";
import { formatEmploymentType, formatJobPlace, formatSalary, formatWorkplaceType } from "@/src/lib/hireuo-jobs";

const DAY_MS = 86_400_000;

function closingText(expiresAt: Date | null, now: number) {
  if (!expiresAt) return null;
  const days = Math.ceil((expiresAt.getTime() - now) / DAY_MS);
  if (days > 7) return null;
  return days <= 1 ? "Closes within a day" : `Closes in ${days} days`;
}

export default async function SavedJobsPage() {
  const { account } = await requireUser("/candidate/saved-jobs");
  const db = getDb();

  const [rows, [preferences], profile] = await Promise.all([
    db
      .select({
        id: jobs.id,
        slug: jobs.slug,
        title: jobs.title,
        description: jobs.description,
        requirements: jobs.requirements,
        location: jobs.location,
        employmentType: jobs.employmentType,
        workplaceType: jobs.workplaceType,
        experienceLevel: jobs.experienceLevel,
        salaryMin: jobs.salaryMin,
        salaryMax: jobs.salaryMax,
        salaryCurrency: jobs.salaryCurrency,
        logoUrl: jobs.logoUrl,
        status: jobs.status,
        expiresAt: jobs.expiresAt,
        companyName: sql<string | null>`COALESCE(${jobs.companyName}, ${companies.name})`,
        applicationId: applications.id,
      })
      .from(savedJobs)
      .innerJoin(jobs, eq(savedJobs.jobId, jobs.id))
      .leftJoin(companies, eq(jobs.companyId, companies.id))
      .leftJoin(applications, and(eq(applications.jobId, jobs.id), eq(applications.candidateAccountId, account.id)))
      .where(eq(savedJobs.accountId, account.id))
      .orderBy(desc(savedJobs.createdAt)),
    db.select({ state: candidateProfiles.state, country: candidateProfiles.country, workplacePreference: candidateProfiles.workplacePreference }).from(candidateProfiles).where(eq(candidateProfiles.accountId, account.id)).limit(1),
    loadCandidateProfileForMatching(account.id),
  ]);

  const scores = await readSavedScores(account.id, rows.map(({ id }) => id));
  const estimate = createProfileMatcher(profile, preferences);
  const now = new Date().getTime();
  const list = rows.map((job) => ({
    ...job,
    isOpen: job.status === "published" && (!job.expiresAt || job.expiresAt.getTime() > now),
    score: scores.get(job.id) ?? estimate?.(job) ?? null,
    closing: closingText(job.expiresAt, now),
  }));
  const open = list.filter(({ isOpen }) => isOpen);
  const closed = list.filter(({ isOpen }) => !isOpen);

  return (
    <div className="space-y-6">
      <PageHeader title="Saved jobs">
        {list.length ? `${open.length} still open${closed.length ? `, ${closed.length} closed` : ""}` : "Jobs you want to come back to"}
      </PageHeader>

      {!list.length && <EmptyState icon={Bookmark} title="No saved jobs yet" description="Tap Save on any job and it will wait for you here, with its closing date and how well it matches your CV." action="Find jobs" href="/candidate/jobs" />}

      {open.length > 0 && (
        <ul className="space-y-3">
          {open.map((job) => (
            <li key={job.id} className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white">
              <Link href={`/candidate/jobs/${job.slug}`} className="group flex items-start gap-3.5 p-4 transition hover:bg-[#F8FAFF] sm:p-5">
                <CompanyMark name={job.companyName} logoUrl={job.logoUrl} />
                <div className="min-w-0 flex-1">
                  <h2 className="break-words text-[17px] font-bold leading-snug text-[#0B1B3D] group-hover:text-[#1746D1]">{job.title}</h2>
                  <p className="mt-0.5 break-words text-sm text-[#475569]">{job.companyName || "Company not disclosed"}</p>
                  <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-[#64748B]">
                    <span className="inline-flex items-center gap-1"><MapPin size={13} className="shrink-0" aria-hidden="true" />{formatJobPlace(job.location)}</span>
                    <span>{formatWorkplaceType(job.workplaceType)}, {formatEmploymentType(job.employmentType).toLowerCase()}</span>
                  </p>
                  {(job.salaryMin || job.salaryMax) ? <p className="mt-1.5 text-sm font-bold text-[#0B1B3D]">{formatSalary(job.salaryMin, job.salaryMax, job.salaryCurrency)}</p> : null}
                </div>
                {job.score !== null && <ScoreRing score={job.score} />}
              </Link>
              <div className="flex items-center gap-1 border-t border-[#E2E8F0] px-2 py-1.5 sm:px-3">
                <RemoveButton jobId={job.id} title={job.title} />
                {job.closing && <span className="text-[13px] font-semibold text-amber-800">{job.closing}</span>}
                {job.applicationId
                  ? <Link href={`/candidate/applications/${job.applicationId}`} className="ml-auto inline-flex min-h-11 items-center px-3 text-sm font-bold text-emerald-700 hover:underline">Applied</Link>
                  : <Link href={`/candidate/jobs/${job.slug}`} className="ml-auto inline-flex min-h-10 shrink-0 items-center whitespace-nowrap rounded-xl bg-[#1746D1] px-4 text-sm font-bold text-white transition hover:bg-[#1237a8]">View job</Link>}
              </div>
            </li>
          ))}
        </ul>
      )}

      {closed.length > 0 && (
        <section>
          <h2 className="text-lg font-bold tracking-tight text-[#0B1B3D]">No longer open</h2>
          <ul className="mt-3 divide-y divide-[#E2E8F0] rounded-2xl border border-[#E2E8F0] bg-white">
            {closed.map((job) => (
              <li key={job.id} className="flex items-center gap-3 py-2 pl-4 pr-2 sm:pl-5">
                <div className="min-w-0 flex-1 py-1.5">
                  <h3 className="break-words text-[15px] font-semibold text-[#475569]">{job.title}</h3>
                  <p className="mt-0.5 break-words text-[13px] text-[#64748B]">{job.companyName || "Company not disclosed"}</p>
                </div>
                <RemoveButton jobId={job.id} title={job.title} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
