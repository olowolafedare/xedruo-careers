import { Bookmark } from "lucide-react";
import { and, desc, eq, sql } from "drizzle-orm";

import { EmptyState } from "@/src/components/candidate/empty-state";
import { BoxGrid, JobBox } from "@/src/components/candidate/job-box";
import { PageHeader } from "@/src/components/candidate/page-header";
import { loadCandidateProfileForMatching, readSavedScores } from "@/src/lib/ai/job-matching-service";
import { createProfileMatcher } from "@/src/lib/ai/profile-match";
import { RemoveButton } from "./remove-button";
import { requireUser } from "@/src/lib/auth/require-user";
import { getDb } from "@/src/lib/db";
import { applications, candidateProfiles, companies, jobs, savedJobs } from "@/src/lib/db/schema";
import { formatJobPlace, formatSalary } from "@/src/lib/hireuo-jobs";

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
    <div className="space-y-4">
      <PageHeader title="Saved jobs">
        {list.length ? "% shows the match with your CV" : "Jobs you want to come back to"}
      </PageHeader>

      {list.length ? (
        <BoxGrid label="Your saved jobs">
          {[...open, ...closed].map((job) => (
            <JobBox
              key={job.id}
              // A closed job has no page to open any more.
              href={job.isOpen ? `/candidate/jobs/${job.slug}` : undefined}
              title={job.title}
              logoUrl={job.logoUrl}
              lines={[job.companyName || "Company not disclosed", job.workplaceType === "remote" ? "Remote" : formatJobPlace(job.location), job.salaryMin || job.salaryMax ? formatSalary(job.salaryMin, job.salaryMax, job.salaryCurrency) : null]}
              ended={!job.isOpen}
              match={job.score}
              corner={<RemoveButton jobId={job.id} title={job.title} />}
              urgent={Boolean(job.closing) && !job.applicationId}
              status={!job.isOpen ? "No longer open" : job.applicationId ? "Applied" : job.closing ?? "Open"}
            />
          ))}
        </BoxGrid>
      ) : (
        <EmptyState icon={Bookmark} title="No saved jobs yet" description="Tap Save on any job and it will wait for you here, with its closing date and how well it matches your CV." action="Find jobs" href="/candidate/jobs" />
      )}
    </div>
  );
}
