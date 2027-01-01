export const instant = false;

import { BriefcaseBusiness } from "lucide-react";
import { and, count, desc, eq, isNull, sql } from "drizzle-orm";

import { EmptyState } from "@/src/components/candidate/empty-state";
import { BoxGrid, JobBox } from "@/src/components/candidate/job-box";
import { PageHeader } from "@/src/components/candidate/page-header";
import { requireUser } from "@/src/lib/auth/require-user";
import { describeStatus, getStageIndex } from "@/src/lib/candidate/application-stages";
import { getDb } from "@/src/lib/db";
import { isMissingTable } from "@/src/lib/db/missing-table";
import { applicationDeliveries, applications, companies, jobs, messages } from "@/src/lib/db/schema";
import { formatJobPlace } from "@/src/lib/hireuo-jobs";

export default async function ApplicationsPage() {
  const { account } = await requireUser("/candidate/applications");
  const db = getDb();
  const [rows, [unread]] = await Promise.all([
    db
      .select({
        id: applications.id,
        status: applications.status,
        title: jobs.title,
        location: jobs.location,
        workplaceType: jobs.workplaceType,
        logoUrl: jobs.logoUrl,
        companyName: sql<string | null>`COALESCE(${jobs.companyName}, ${companies.name})`,
      })
      .from(applications)
      .innerJoin(jobs, eq(applications.jobId, jobs.id))
      .leftJoin(companies, eq(jobs.companyId, companies.id))
      .where(eq(applications.candidateAccountId, account.id))
      .orderBy(desc(applications.updatedAt)),
    db.select({ total: count() }).from(messages).where(and(eq(messages.recipientAccountId, account.id), isNull(messages.readAt))),
  ]);

  // Shown on its box, because this is the one thing that can go wrong after sending.
  const undelivered = new Set(rows.length ? await db.select({ id: applicationDeliveries.applicationId }).from(applicationDeliveries)
    .innerJoin(applications, eq(applicationDeliveries.applicationId, applications.id))
    .where(and(eq(applications.candidateAccountId, account.id), eq(applicationDeliveries.status, "failed"), sql`${applicationDeliveries.target}->>'only' = 'true'`))
    .then((found) => found.map(({ id }) => id), (error) => { if (isMissingTable(error)) return []; throw error; }) : []);
  const list = rows.map((row) => ({ ...row, stage: getStageIndex(row.status), ...describeStatus(row.status) }));
  const active = list.filter(({ stage }) => stage >= 0);
  const ended = list.filter(({ stage }) => stage < 0);

  return (
    <div className="space-y-4">
      <PageHeader title="My jobs" unread={unread?.total ?? 0}>
        {list.length ? `${active.length} in progress${ended.length ? `, ${ended.length} ended` : ""}` : "Every job you apply for, and where it stands"}
      </PageHeader>

      {list.length ? (
        <BoxGrid label="Your applications">
          {[...active, ...ended].map((application) => (
            <JobBox
              key={application.id}
              href={`/candidate/applications/${application.id}`}
              title={application.title}
              logoUrl={application.logoUrl}
              lines={[application.companyName || "Company not disclosed", application.workplaceType === "remote" ? "Remote" : formatJobPlace(application.location)]}
              ended={application.stage < 0}
              step={application.stage < 0 ? undefined : application.stage + 1}
              status={undelivered.has(application.id) ? "Not delivered yet" : application.label}
              urgent={undelivered.has(application.id)}
            />
          ))}
        </BoxGrid>
      ) : (
        <EmptyState icon={BriefcaseBusiness} title="No applications yet" description="Apply for a job and follow it here, from application to offer." action="Find jobs" href="/candidate/jobs" />
      )}
    </div>
  );
}
