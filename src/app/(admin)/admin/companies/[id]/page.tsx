import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { and, count, desc, eq } from "drizzle-orm";

import { VerifiedBadge } from "@/src/components/shared/verified-badge";
import { editCompany, setCompanyStatus } from "@/src/features/admin/actions/directory";
import { ActionDialog, Field } from "@/src/features/admin/components/action-dialog";
import { BadgePanel } from "@/src/features/admin/components/badge-panel";
import { Cell, Empty, Facts, Notice, PageHeader, Panel, Row, RowTitle, StatusPill, Table, buttonClass, fieldClass } from "@/src/features/admin/components/ui";
import { formatDate, formatDateTime, humanize, isUuid } from "@/src/features/admin/format";
import { personName } from "@/src/features/admin/queries";
import { requireStaff } from "@/src/lib/auth/require-staff";
import { getCurrentBadge, getLatestApplication } from "@/src/lib/badges/store";
import { getDb } from "@/src/lib/db";
import { accounts, applications, candidateProfiles, companies, companyMemberships, companyVerificationReviews, jobs, recruiterProfiles } from "@/src/lib/db/schema";

export const metadata: Metadata = { title: "Company" };

export default async function CompanyPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, { can }] = await Promise.all([params, requireStaff()]);
  if (!isUuid(id)) notFound();
  const db = getDb();
  const [[company], team, recentJobs, [{ jobTotal }], reviews, badge, application] = await Promise.all([
    db.select().from(companies).where(eq(companies.id, id)).limit(1),
    db.select({ id: accounts.id, email: accounts.email, name: personName, role: companyMemberships.role, status: companyMemberships.status }).from(companyMemberships).innerJoin(accounts, eq(companyMemberships.accountId, accounts.id)).leftJoin(candidateProfiles, eq(candidateProfiles.accountId, accounts.id)).leftJoin(recruiterProfiles, eq(recruiterProfiles.accountId, accounts.id)).where(eq(companyMemberships.companyId, id)).orderBy(companyMemberships.createdAt).limit(50),
    db.select({ id: jobs.id, title: jobs.title, status: jobs.status, createdAt: jobs.createdAt, applicants: count(applications.id) }).from(jobs).leftJoin(applications, eq(applications.jobId, jobs.id)).where(eq(jobs.companyId, id)).groupBy(jobs.id).orderBy(desc(jobs.createdAt)).limit(10),
    db.select({ jobTotal: count() }).from(jobs).where(eq(jobs.companyId, id)),
    db.select({ id: companyVerificationReviews.id, status: companyVerificationReviews.newStatus, note: companyVerificationReviews.note, at: companyVerificationReviews.createdAt, reviewer: accounts.email }).from(companyVerificationReviews).leftJoin(accounts, eq(companyVerificationReviews.reviewerAccountId, accounts.id)).where(and(eq(companyVerificationReviews.companyId, id))).orderBy(desc(companyVerificationReviews.createdAt)).limit(20),
    getCurrentBadge({ companyId: id }),
    getLatestApplication({ companyId: id }),
  ]);
  if (!company) notFound();
  const status = company.verificationStatus;
  const isStopped = status === "suspended" || status === "rejected";

  return (
    <>
      <PageHeader
        title={<span className="flex flex-wrap items-center gap-2.5 break-words">{company.name}{badge && !isStopped && <VerifiedBadge size="lg" />}<StatusPill status={status} /></span>}
        actions={
          <>
            {!isStopped && <a href={`/companies/${company.slug}`} target="_blank" rel="noreferrer" className={buttonClass.quiet}>Public page</a>}
            {can("companies.edit") && (
              <ActionDialog action={editCompany} fields={{ id }} label="Edit details" title="Edit company" confirm="Save details">
                <Field label="Company name"><input name="name" required maxLength={160} defaultValue={company.name} className={fieldClass} /></Field>
                <Field label="Website"><input name="website" type="url" maxLength={300} defaultValue={company.website ?? ""} placeholder="https://" className={fieldClass} /></Field>
                <Field label="CAC or registration number"><input name="registrationNumber" maxLength={60} defaultValue={company.registrationNumber ?? ""} className={fieldClass} /></Field>
                <Field label="Address"><input name="address" maxLength={300} defaultValue={company.address ?? ""} className={fieldClass} /></Field>
                <Field label="Description"><textarea name="description" maxLength={2000} rows={4} defaultValue={company.description ?? ""} className={fieldClass} /></Field>
              </ActionDialog>
            )}
            {can("companies.review") && (
              <>
                {["pending", "under_review"].includes(status) && <ActionDialog action={setCompanyStatus} fields={{ id, status: "information_requested" }} label="Ask for details" title="Ask for more information" confirm="Send request" reason="required" reasonHint="The company sees this. Say exactly what you need." />}
                {status !== "rejected" && status !== "approved" && status !== "suspended" && <ActionDialog action={setCompanyStatus} fields={{ id, status: "rejected" }} label="Reject" tone="danger" title={`Reject ${company.name}?`} description="Its live jobs are paused and it can't publish new ones." confirm="Reject company" reason="required" reasonHint="The company sees this." />}
                {status === "approved" && <ActionDialog action={setCompanyStatus} fields={{ id, status: "suspended" }} label="Suspend" tone="danger" title={`Suspend ${company.name}?`} description="Its page and jobs are hidden, and it can't publish until you approve it again." confirm="Suspend company" reason="required" reasonHint="The company sees this." />}
                {status !== "approved" && <ActionDialog action={setCompanyStatus} fields={{ id, status: "approved" }} label={isStopped ? "Reinstate" : "Approve"} tone="primary" title={isStopped ? `Reinstate ${company.name}?` : `Approve ${company.name}?`} description={isStopped ? "Jobs that this pause took offline go live again." : "This confirms the company is real. It does not give the blue badge."} confirm={isStopped ? "Reinstate company" : "Approve company"} reason="optional" />}
              </>
            )}
          </>
        }
      />
      {isStopped && <Notice tone="bad"><strong>{humanize(status)}.</strong> {reviews[0]?.note ?? "No reason was saved."}</Notice>}
      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <div className="min-w-0 space-y-6">
          <Panel title={`Jobs (${jobTotal.toLocaleString("en")})`} flush>
            {recentJobs.length ? <Table head={["Job", "Applicants", "Created", "Status"]}>{recentJobs.map((job) => <Row key={job.id}><Cell><RowTitle href={`/admin/jobs/${job.id}`} title={job.title} /></Cell><Cell className="tabular-nums">{job.applicants}</Cell><Cell className="whitespace-nowrap">{formatDate(job.createdAt)}</Cell><Cell><StatusPill status={job.status} /></Cell></Row>)}</Table> : <Empty title="No jobs yet" />}
          </Panel>
          <Panel title="Team" flush>
            {team.length ? <Table head={["Person", "Role", "Status"]}>{team.map((person) => <Row key={person.id}><Cell><RowTitle href={`/admin/users/${person.id}`} title={person.name ?? person.email ?? "No name yet"} detail={person.email} /></Cell><Cell>{humanize(person.role)}</Cell><Cell><StatusPill status={person.status} /></Cell></Row>)}</Table> : <Empty title="Nobody is linked to this company" />}
          </Panel>
          <Panel title="Review history" flush>
            {reviews.length ? <ul className="divide-y divide-[#E2E8F0]">{reviews.map((review) => <li key={review.id} className="border-[#E2E8F0] px-5 py-3 text-sm"><div className="flex items-center justify-between gap-3"><StatusPill status={review.status} /><span className="text-xs text-[#64748B]">{review.reviewer ?? "Staff"}, {formatDateTime(review.at)}</span></div>{review.note && <p className="mt-2 break-words text-[#475569]">{review.note}</p>}</li>)}</ul> : <Empty title="Not reviewed yet" />}
          </Panel>
        </div>
        <div className="min-w-0 space-y-6">
          <BadgePanel subject="company" id={id} name={company.name} badge={badge} application={application} canManage={can("badges.manage") && !isStopped} />
          <Panel title="Details">
            <Facts items={[
              ["Business email", company.businessEmail],
              ["Phone", company.contactPhone],
              ["Website", company.website && /^https?:\/\//i.test(company.website) ? <a href={company.website} target="_blank" rel="noreferrer noopener" className="text-[#1746D1] hover:underline">{company.website.replace(/^https?:\/\//i, "")}</a> : null],
              ["CAC number", company.registrationNumber],
              ["Address", company.address],
              ["Joined", formatDate(company.createdAt)],
              ["Approved", company.verifiedAt ? formatDate(company.verifiedAt) : "Not yet"],
            ]} />
            {company.description && <p className="mt-5 whitespace-pre-wrap break-words border-t border-[#E2E8F0] pt-4 text-sm leading-6 text-[#475569]">{company.description}</p>}
          </Panel>
        </div>
      </div>
    </>
  );
}
