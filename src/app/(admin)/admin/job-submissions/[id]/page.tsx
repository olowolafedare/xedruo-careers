import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq, ilike, notInArray } from "drizzle-orm";

import { publishSubmission, reviewSubmission } from "@/src/features/admin/actions/jobs";
import { ActionDialog, Field } from "@/src/features/admin/components/action-dialog";
import { Facts, Notice, PageHeader, Panel, StatusPill, buttonClass, fieldClass } from "@/src/features/admin/components/ui";
import { formatDateTime, isUuid, likePattern } from "@/src/features/admin/format";
import { waitingSubmissionStatuses } from "@/src/features/admin/queries";
import { requireStaff } from "@/src/lib/auth/require-staff";
import { getDb } from "@/src/lib/db";
import { companies, submittedJobs } from "@/src/lib/db/schema";
import { formatEmploymentType, formatSalary, formatWorkplaceType } from "@/src/lib/hireuo-jobs";

export const metadata: Metadata = { title: "Job submission" };

export default async function JobSubmissionPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, { can }] = await Promise.all([params, requireStaff()]);
  if (!isUuid(id)) notFound();
  const db = getDb();
  const [job] = await db.select().from(submittedJobs).where(eq(submittedJobs.id, id)).limit(1);
  if (!job) notFound();
  const matches = await db.select({ id: companies.id, name: companies.name, email: companies.businessEmail }).from(companies).where(and(ilike(companies.name, likePattern(job.companyName.trim())), notInArray(companies.verificationStatus, ["suspended", "rejected"]))).limit(20);
  const isWaiting = (waitingSubmissionStatuses as readonly string[]).includes(job.status);

  return (
    <>
      <PageHeader
        title={<span className="flex flex-wrap items-center gap-2.5 break-words">{job.title}<StatusPill status={job.status} /></span>}
        actions={
          <>
            {job.publishedJobId && <Link href={`/admin/jobs/${job.publishedJobId}`} className={buttonClass.quiet}>Open the job</Link>}
            {can("jobs.review") && isWaiting && (
              <>
                {job.status === "pending" && <ActionDialog action={reviewSubmission} fields={{ id, decision: "under_review" }} label="Mark as under review" title="Mark as under review?" description="Other staff can see that someone is on it." confirm="Mark as under review" />}
                <ActionDialog action={reviewSubmission} fields={{ id, decision: "rejected" }} label="Reject" tone="danger" title="Reject this submission?" confirm="Reject" reason="required" reasonHint="Kept with the submission." />
                <ActionDialog action={publishSubmission} fields={{ id }} label="Publish" tone="primary" title="Publish this job" description="It goes live now and stays open for 30 days." confirm="Publish job">
                  <Field label="Under which company" hint={matches.length ? undefined : "No company here has this name yet."}><select name="companyId" defaultValue={matches[0]?.id ?? "new"} className={fieldClass}>{matches.map((company) => <option key={company.id} value={company.id}>{company.name} ({company.email})</option>)}<option value="new">Create a new company: {job.companyName}</option></select></Field>
                </ActionDialog>
              </>
            )}
          </>
        }
      />
      {job.reviewNote && <Notice tone="info">{job.reviewNote}</Notice>}
      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <Panel title="What was sent">
          <div className="space-y-6">{([["Description", job.description], ["Responsibilities", job.responsibilities], ["Requirements", job.requirements], ["Original message", job.rawMessage]] as const).map(([title, text]) => text && <div key={title}><h3 className="text-sm font-bold text-[#0B1B3D]">{title}</h3><p className="mt-2 max-w-[75ch] whitespace-pre-wrap break-words text-sm leading-6 text-[#475569]">{text}</p></div>)}</div>
        </Panel>
        <Panel title="Details" className="h-fit"><Facts items={[["Company", job.companyName], ["Company website", job.companyWebsite], ["Company email", job.companyEmail], ["Company phone", job.companyPhone], ["Location", job.location], ["Job type", formatEmploymentType(job.employmentType)], ["Work type", formatWorkplaceType(job.workplaceType)], ["Salary", formatSalary(job.salaryMin, job.salaryMax, job.salaryCurrency)], ["Apply at", job.applicationUrl ?? job.applicationEmail], ["Sent by", job.contactName], ["Their email", job.contactEmail], ["Their phone", job.contactPhone], ["Sent", formatDateTime(job.createdAt)]]} /></Panel>
      </div>
    </>
  );
}
