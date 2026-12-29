import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { and, count, desc, eq, gt, isNull } from "drizzle-orm";

import { Avatar } from "@/src/components/shared/avatar";
import { VerifiedBadge } from "@/src/components/shared/verified-badge";
import { messageAccount, reinstateAccount, setStaffRole, signOutAccount, suspendAccount } from "@/src/features/admin/actions/directory";
import { ActionDialog, Field } from "@/src/features/admin/components/action-dialog";
import { ActivityList } from "@/src/features/admin/components/activity-list";
import { BadgePanel } from "@/src/features/admin/components/badge-panel";
import { Cell, Empty, Facts, Notice, PageHeader, Panel, Row, RowTitle, StatusPill, Table, fieldClass } from "@/src/features/admin/components/ui";
import { formatDate, formatDateTime, humanize, isUuid } from "@/src/features/admin/format";
import { getActivity } from "@/src/features/admin/queries";
import { getActiveHold } from "@/src/lib/admin/holds";
import { staffRoleDescriptions, staffRoleLabels, staffRoleOrder, strongestRole } from "@/src/lib/admin/permissions";
import { requireStaff } from "@/src/lib/auth/require-staff";
import { getCurrentBadge, getLatestApplication } from "@/src/lib/badges/store";
import { getDb } from "@/src/lib/db";
import { accounts, applications, auditLogs, candidateDocuments, candidateProfiles, companies, companyMemberships, jobs, recruiterProfiles, sessions, staffRoles } from "@/src/lib/db/schema";
import { createProfilePictureUrl } from "@/src/lib/storage/r2";

export const metadata: Metadata = { title: "User" };

export default async function UserPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, { account: me, staff, can }] = await Promise.all([params, requireStaff()]);
  if (!isUuid(id)) notFound();
  const db = getDb();
  const [[account], [seeker], [recruiter], memberships, sent, [{ sentTotal }], [resume], openSessions, roles, hold, badge, application, activity] = await Promise.all([
    db.select().from(accounts).where(eq(accounts.id, id)).limit(1),
    db.select().from(candidateProfiles).where(eq(candidateProfiles.accountId, id)).limit(1),
    db.select().from(recruiterProfiles).where(eq(recruiterProfiles.accountId, id)).limit(1),
    db.select({ id: companies.id, name: companies.name, role: companyMemberships.role, status: companyMemberships.status }).from(companyMemberships).innerJoin(companies, eq(companyMemberships.companyId, companies.id)).where(eq(companyMemberships.accountId, id)),
    db.select({ id: applications.id, status: applications.status, at: applications.submittedAt, jobId: jobs.id, title: jobs.title, company: companies.name }).from(applications).innerJoin(jobs, eq(applications.jobId, jobs.id)).innerJoin(companies, eq(jobs.companyId, companies.id)).where(eq(applications.candidateAccountId, id)).orderBy(desc(applications.submittedAt)).limit(10),
    db.select({ sentTotal: count() }).from(applications).where(eq(applications.candidateAccountId, id)),
    db.select({ id: candidateDocuments.id }).from(candidateDocuments).where(and(eq(candidateDocuments.accountId, id), eq(candidateDocuments.documentType, "resume"))).limit(1),
    db.select({ id: sessions.id, lastUsedAt: sessions.lastUsedAt, createdAt: sessions.createdAt }).from(sessions).where(and(eq(sessions.accountId, id), isNull(sessions.revokedAt), gt(sessions.expiresAt, new Date()))).orderBy(desc(sessions.lastUsedAt)),
    db.select({ role: staffRoles.role }).from(staffRoles).where(and(eq(staffRoles.accountId, id), isNull(staffRoles.revokedAt))),
    getActiveHold("account", id),
    getCurrentBadge({ accountId: id }),
    getLatestApplication({ accountId: id }),
    getActivity({ limit: 10, where: and(eq(auditLogs.entityType, "account"), eq(auditLogs.entityId, id)) }),
  ]);
  if (!account) notFound();

  const name = seeker?.fullName || recruiter?.fullName || account.email || "This user";
  const role = roles.length ? strongestRole(roles.map((row) => row.role)) : null;
  const picture = seeker?.profilePictureKey ? await createProfilePictureUrl(seeker.profilePictureKey).catch(() => null) : null;
  const canManage = can("users.manage") && id !== me.id && (!role || staff.role === "super_admin");

  return (
    <>
      <PageHeader
        title={<span className="flex items-center gap-3"><Avatar src={picture} name={name} size="lg" /><span className="flex min-w-0 items-center gap-2 break-words">{name}{badge && !hold && <VerifiedBadge size="lg" />}</span></span>}
        actions={canManage && (
          <>
            <ActionDialog action={messageAccount} fields={{ id }} label="Send notification" title={`Notify ${name}`} description="It appears in their notifications on the site." confirm="Send">
              <Field label="Title"><input name="title" required maxLength={120} className={fieldClass} /></Field>
              <Field label="Message"><textarea name="message" required maxLength={1000} rows={4} className={fieldClass} /></Field>
            </ActionDialog>
            {openSessions.length > 0 && <ActionDialog action={signOutAccount} fields={{ id }} label="Sign out everywhere" title={`Sign ${name} out?`} description="They are signed out on every device and can sign in again." confirm="Sign out" />}
            {hold
              ? <ActionDialog action={reinstateAccount} fields={{ id }} label="Reinstate" tone="primary" title={`Let ${name} back in?`} description="They can sign in and use the site again." confirm="Reinstate" />
              : <ActionDialog action={suspendAccount} fields={{ id }} label="Suspend" tone="danger" title={`Suspend ${name}?`} description="They are signed out now and can't sign in until someone reinstates them. Their badge is hidden meanwhile." confirm="Suspend" reason="required" reasonHint="For staff only. They won't see it." />}
          </>
        )}
      />
      {hold && <Notice tone="bad"><strong>Suspended {formatDate(hold.placedAt)}.</strong> {hold.reason}</Notice>}
      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <div className="min-w-0 space-y-6">
          <Panel title={`Applications (${sentTotal})`} flush>
            {sent.length ? (
              <Table head={["Job", "Sent", "Stage"]}>{sent.map((row) => <Row key={row.id}><Cell><RowTitle href={`/admin/jobs/${row.jobId}`} title={row.title} detail={row.company} /></Cell><Cell className="whitespace-nowrap">{formatDate(row.at)}</Cell><Cell><StatusPill status={row.status} /></Cell></Row>)}</Table>
            ) : <Empty title="No applications yet" />}
          </Panel>
          <Panel title="Staff actions on this account" flush><ActivityList rows={activity} exact /></Panel>
        </div>
        <div className="min-w-0 space-y-6">
          <BadgePanel subject="account" id={id} name={name} badge={badge} application={application} canManage={can("badges.manage") && id !== me.id} />
          <Panel title="Details">
            <Facts items={[
              ["Email", account.email],
              ["Phone", seeker?.phone || recruiter?.phone],
              ["Job title", seeker?.headline],
              ["Location", [seeker?.city, seeker?.state, seeker?.country].filter(Boolean).join(", ")],
              ["Experience", seeker?.yearsExperience != null && `${seeker.yearsExperience} years`],
              ["CV uploaded", seeker && (resume ? "Yes" : "No")],
              ["Seen by employers", seeker && (seeker.discoverable ? "Yes" : "No")],
              ["Joined", formatDate(account.createdAt)],
              ["Signed in on", openSessions.length ? `${openSessions.length} ${openSessions.length === 1 ? "device" : "devices"}` : "No devices"],
              ["Last active", openSessions[0] ? formatDateTime(openSessions[0].lastUsedAt ?? openSessions[0].createdAt) : null],
            ]} />
          </Panel>
          {memberships.length > 0 && <Panel title="Companies" flush><ul className="divide-y divide-[#E2E8F0]">{memberships.map((row) => <li key={row.id} className="flex items-center justify-between gap-3 border-[#E2E8F0] px-5 py-3 text-sm"><RowTitle href={`/admin/companies/${row.id}`} title={row.name} detail={humanize(row.role)} /><StatusPill status={row.status} /></li>)}</ul></Panel>}
          <Panel title="Staff access">
            <p className="text-sm leading-6 text-[#64748B]">{role ? <><strong className="text-[#0B1B3D]">{staffRoleLabels[role]}.</strong> {staffRoleDescriptions[role]}.</> : "Not on the staff."}</p>
            {can("staff.manage") && (
              <div className="mt-4">
                <ActionDialog action={setStaffRole} fields={{ id }} label={role ? "Change role" : "Add to staff"} title={`Staff role for ${name}`} description="It applies the next time they open the admin." confirm="Save role">
                  <Field label="Role"><select name="role" defaultValue={role ?? "support"} className={fieldClass}>{staffRoleOrder.map((option) => <option key={option} value={option}>{staffRoleLabels[option]}: {staffRoleDescriptions[option]}</option>)}{role && <option value="none">Remove staff access</option>}</select></Field>
                </ActionDialog>
              </div>
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}
