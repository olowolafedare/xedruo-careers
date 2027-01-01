import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { count, desc, eq } from "drizzle-orm";

import { saveApplicationEmail } from "@/src/features/admin/actions/delivery";
import { approveJob, rejectJob, takeDownJob } from "@/src/features/admin/actions/jobs";
import { ActionDialog, Field } from "@/src/features/admin/components/action-dialog";
import { Empty, Facts, Notice, PageHeader, Panel, StatusPill, buttonClass, fieldClass } from "@/src/features/admin/components/ui";
import { formatDate, formatDateTime, humanize, isUuid } from "@/src/features/admin/format";
import { getActiveHold } from "@/src/lib/admin/holds";
import { getApplyRoute } from "@/src/lib/applications/route";
import { channelNames } from "@/src/lib/applications/source-support";
import { requireStaff } from "@/src/lib/auth/require-staff";
import { getDb } from "@/src/lib/db";
import { orIfMissing } from "@/src/lib/db/missing-table";
import { accounts, applications, companies, jobApplicationSettings, jobProviders, jobs, jobStatusHistory } from "@/src/lib/db/schema";
import { formatEmploymentType, formatJobPlace, formatSalary, formatWorkplaceType } from "@/src/lib/hireuo-jobs";

export const metadata: Metadata = { title: "Job" };

export default async function JobPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, { can }] = await Promise.all([params, requireStaff()]);
  if (!isUuid(id)) notFound();
  const db = getDb();
  const [[row], history, stages, hold] = await Promise.all([
    db.select({ job: jobs, company: companies, source: jobProviders.name, poster: accounts.email }).from(jobs).innerJoin(companies, eq(jobs.companyId, companies.id)).leftJoin(jobProviders, eq(jobs.providerId, jobProviders.id)).leftJoin(accounts, eq(jobs.createdBy, accounts.id)).where(eq(jobs.id, id)).limit(1),
    db.select({ id: jobStatusHistory.id, from: jobStatusHistory.previousStatus, to: jobStatusHistory.newStatus, note: jobStatusHistory.note, at: jobStatusHistory.createdAt, by: accounts.email }).from(jobStatusHistory).leftJoin(accounts, eq(jobStatusHistory.changedBy, accounts.id)).where(eq(jobStatusHistory.jobId, id)).orderBy(desc(jobStatusHistory.createdAt)).limit(20),
    db.select({ status: applications.status, value: count() }).from(applications).where(eq(applications.jobId, id)).groupBy(applications.status),
    getActiveHold("job", id),
  ]);
  if (!row) notFound();
  const { job, company, source, poster } = row;
  const [route, [settings]] = await Promise.all([
    getApplyRoute(job),
    orIfMissing(db.select({ email: jobApplicationSettings.applicationEmail }).from(jobApplicationSettings).where(eq(jobApplicationSettings.jobId, id)).limit(1), []),
  ]);
  const isLive = job.status === "published";
  const sections = [["Description", job.description], ["Responsibilities", job.responsibilities], ["Requirements", job.requirements]] as const;

  return (
    <>
      <PageHeader
        title={<span className="flex flex-wrap items-center gap-2.5 break-words">{job.title}<StatusPill status={job.status} label={hold ? "Taken down" : isLive ? "Live" : undefined} /></span>}
        actions={
          <>
            {isLive && <a href={`/jobs/${job.slug}`} target="_blank" rel="noreferrer" className={buttonClass.quiet}>View on site</a>}
            {can("jobs.review") && (
              <>
                {job.status === "pending_review" && <ActionDialog action={rejectJob} fields={{ id }} label="Send back" tone="danger" title="Send this job back?" description="It becomes a draft again, so the employer can fix it and publish again." confirm="Send back" reason="required" reasonHint="The employer sees this. Say what to change." />}
                {job.status !== "archived" && job.status !== "pending_review" && <ActionDialog action={takeDownJob} fields={{ id }} label="Take down" tone="danger" title="Take this job down?" description="It disappears from the site and the employer can't publish it again. You can restore it later." confirm="Take down" reason="required" reasonHint="The employer sees this." />}
                {(job.status === "pending_review" || hold) && <ActionDialog action={approveJob} fields={{ id }} label={hold ? "Restore" : "Approve"} tone="primary" title={hold ? "Restore this job?" : "Approve this job?"} description="It goes live now and stays open for 30 days." confirm={hold ? "Restore and publish" : "Approve and publish"} />}
              </>
            )}
          </>
        }
      />
      {hold && <Notice tone="bad"><strong>Taken down {formatDate(hold.placedAt)}.</strong> {hold.reason}</Notice>}
      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <Panel title="What the job says">
          <div className="space-y-6">{sections.map(([title, text]) => text && <div key={title}><h3 className="text-sm font-bold text-[#0B1B3D]">{title}</h3><p className="mt-2 max-w-[75ch] whitespace-pre-wrap break-words text-sm leading-6 text-[#475569]">{text}</p></div>)}</div>
        </Panel>
        <div className="min-w-0 space-y-6">
          <Panel title="Details">
            <Facts items={[
              ["Company", job.providerId ? job.companyName ?? company.name : <Link key="company" href={`/admin/companies/${company.id}`} className="text-[#1746D1] hover:underline">{company.name}</Link>],
              ["Company status", !job.providerId && humanize(company.verificationStatus)],
              ["Source", source ?? "Posted by the employer"],
              ["Posted by", !job.providerId && <Link key="poster" href={`/admin/users/${job.createdBy}`} className="text-[#1746D1] hover:underline">{poster ?? "Open account"}</Link>],
              ["Location", formatJobPlace(job.location)],
              ["Work type", formatWorkplaceType(job.workplaceType)],
              ["Job type", formatEmploymentType(job.employmentType)],
              ["Salary", formatSalary(job.salaryMin, job.salaryMax, job.salaryCurrency)],
              ["Created", formatDate(job.createdAt)],
              ["Went live", job.publishedAt ? formatDate(job.publishedAt) : "Not yet"],
              ["Closes", job.expiresAt ? formatDate(job.expiresAt) : "Not set"],
            ]} />
          </Panel>
          <Panel
            title="How people apply"
            action={can("applications.manage") && (
              <ActionDialog action={saveApplicationEmail} fields={{ id }} label={settings?.email ? "Change email" : "Add email"} title="Where should applications go?" description="Use this only when the employer has agreed to get applications from Hireuo at this address. They will receive people's CVs." confirm="Save">
                <Field label="Employer's email" hint="Leave it empty to stop sending applications by email."><input name="email" type="email" maxLength={254} defaultValue={settings?.email ?? ""} className={fieldClass} /></Field>
              </ActionDialog>
            )}
          >
            <Facts items={[
              ["On Hireuo", route.kind === "hireuo" ? "Yes" : "No, the employer can't receive applications from here"],
              ["Employer reads them in", route.kind === "hireuo" && route.inWorkspace && "Their Hireuo workspace"],
              ["Also sent to", route.kind === "hireuo" && route.delivery && channelNames[route.delivery.channel]],
              ["Email address", settings?.email],
            ]} />
          </Panel>
          <Panel title={`Applicants (${stages.reduce((sum, stage) => sum + stage.value, 0)})`}>{stages.length ? <Facts items={stages.map((stage) => [humanize(stage.status), stage.value])} /> : <p className="text-sm text-[#64748B]">Nobody has applied yet.</p>}</Panel>
          <Panel title="History" flush>{history.length ? <ul className="divide-y divide-[#E2E8F0]">{history.map((entry) => <li key={entry.id} className="border-[#E2E8F0] px-5 py-3 text-sm"><p className="font-semibold text-[#0B1B3D]">{entry.from ? `${humanize(entry.from)} to ${humanize(entry.to).toLowerCase()}` : humanize(entry.to)}</p>{entry.note && <p className="mt-0.5 break-words text-[#475569]">{entry.note}</p>}<p className="mt-0.5 text-xs text-[#64748B]">{entry.by ?? "System"}, {formatDateTime(entry.at)}</p></li>)}</ul> : <Empty title="No staff decisions yet" />}</Panel>
        </div>
      </div>
    </>
  );
}
