import type { Metadata } from "next";
import Link from "next/link";
import { and, asc, count, desc, eq, inArray, sql, type SQL } from "drizzle-orm";

import { VerifiedBadge } from "@/src/components/shared/verified-badge";
import { inviteToBadge } from "@/src/features/admin/actions/badges";
import { ActionDialog, Field } from "@/src/features/admin/components/action-dialog";
import { routeLabels } from "@/src/features/admin/components/badge-panel";
import { Cell, Empty, PageHeader, Pager, Panel, Pill, Row, RowTitle, StatusPill, Table, Tabs, Toolbar, fieldClass } from "@/src/features/admin/components/ui";
import { formatDate, readPage, readParam, timeAgo, type SearchParams } from "@/src/features/admin/format";
import { getInviteSuggestions, getQueueCounts } from "@/src/features/admin/queries";
import { requireStaff } from "@/src/lib/auth/require-staff";
import { badgeStatusLabels, planLabel } from "@/src/lib/badges/rules";
import { activeBadge } from "@/src/lib/badges/store";
import { getDb } from "@/src/lib/db";
import { accounts, badgeApplications, badges, candidateProfiles, companies, recruiterProfiles } from "@/src/lib/db/schema";

export const metadata: Metadata = { title: "Blue badges" };
const PAGE_SIZE = 25;
const holder = sql<string | null>`COALESCE(${companies.name}, NULLIF(${candidateProfiles.fullName}, ''), NULLIF(${recruiterProfiles.fullName}, ''), ${accounts.email})`;

async function Requests({ where, page, view, oldestFirst }: { where?: SQL; page: number; view: string; oldestFirst: boolean }) {
  const db = getDb();
  const [[{ total }], rows] = await Promise.all([
    db.select({ total: count() }).from(badgeApplications).where(where),
    db.select({ id: badgeApplications.id, name: holder, companyId: badgeApplications.companyId, route: badgeApplications.route, plan: badgeApplications.plan, status: badgeApplications.status, dueAt: badgeApplications.reviewDueAt, createdAt: badgeApplications.createdAt, submittedAt: badgeApplications.submittedAt }).from(badgeApplications).leftJoin(companies, eq(badgeApplications.companyId, companies.id)).leftJoin(accounts, eq(badgeApplications.accountId, accounts.id)).leftJoin(candidateProfiles, eq(candidateProfiles.accountId, accounts.id)).leftJoin(recruiterProfiles, eq(recruiterProfiles.accountId, accounts.id)).where(where).orderBy(oldestFirst ? asc(badgeApplications.reviewDueAt) : desc(badgeApplications.createdAt)).limit(PAGE_SIZE).offset((page - 1) * PAGE_SIZE),
  ]);
  const now = new Date();
  return (
    <>
      {rows.length ? (
        <Table head={["Name", "Route", "Sent", "Decision due", "Status"]}>
          {rows.map((row) => (
            <Row key={row.id}>
              <Cell><RowTitle href={`/admin/badges/${row.id}`} title={row.name ?? "Unnamed"} detail={row.companyId ? "Company" : "Person"} /></Cell>
              <Cell>{row.route === "paid" ? `Paid, ${planLabel(row.plan).toLowerCase()}` : "Invited"}</Cell>
              <Cell className="whitespace-nowrap">{formatDate(row.submittedAt ?? row.createdAt)}</Cell>
              <Cell className="whitespace-nowrap">{row.status === "submitted" && row.dueAt ? <Pill tone={row.dueAt < now ? "bad" : "neutral"}>{row.dueAt < now ? `Overdue, ${timeAgo(row.dueAt)}` : timeAgo(row.dueAt)}</Pill> : ""}</Cell>
              <Cell><StatusPill status={row.status} label={badgeStatusLabels[row.status]} /></Cell>
            </Row>
          ))}
        </Table>
      ) : <Empty title={oldestFirst ? "No requests waiting" : "Nothing here yet"}>{oldestFirst ? "When someone sends their details for the badge, the request shows up here with the date it must be decided by." : undefined}</Empty>}
      <Pager path="/admin/badges" page={page} pageSize={PAGE_SIZE} total={total} keep={{ view }} />
    </>
  );
}

async function Holders({ page }: { page: number }) {
  const db = getDb();
  const [[{ total }], rows] = await Promise.all([
    db.select({ total: count() }).from(badges).where(activeBadge()),
    db.select({ id: badges.id, name: holder, accountId: badges.accountId, companyId: badges.companyId, route: badges.route, plan: badges.plan, startsAt: badges.startsAt, expiresAt: badges.expiresAt }).from(badges).leftJoin(companies, eq(badges.companyId, companies.id)).leftJoin(accounts, eq(badges.accountId, accounts.id)).leftJoin(candidateProfiles, eq(candidateProfiles.accountId, accounts.id)).leftJoin(recruiterProfiles, eq(recruiterProfiles.accountId, accounts.id)).where(activeBadge()).orderBy(sql`${badges.expiresAt} ASC NULLS LAST`, desc(badges.startsAt)).limit(PAGE_SIZE).offset((page - 1) * PAGE_SIZE),
  ]);
  return (
    <>
      {rows.length ? <Table head={["Name", "How they got it", "Since", "Ends"]}>{rows.map((row) => <Row key={row.id}><Cell><RowTitle href={row.companyId ? `/admin/companies/${row.companyId}` : `/admin/users/${row.accountId}`} title={row.name ?? "Unnamed"} detail={row.companyId ? "Company" : "Person"} badge={<VerifiedBadge />} /></Cell><Cell>{routeLabels[row.route]}{row.plan ? `, ${planLabel(row.plan).toLowerCase()}` : ""}</Cell><Cell className="whitespace-nowrap">{formatDate(row.startsAt)}</Cell><Cell className="whitespace-nowrap">{row.expiresAt ? formatDate(row.expiresAt) : "No end date"}</Cell></Row>)}</Table> : <Empty title="Nobody has the badge yet">Invite a strong user or company to get the first one.</Empty>}
      <Pager path="/admin/badges" page={page} pageSize={PAGE_SIZE} total={total} keep={{ view: "active" }} />
    </>
  );
}

function InviteButton({ id, subject, name }: { id: string; subject: "account" | "company"; name: string }) {
  return (
    <ActionDialog action={inviteToBadge} fields={{ id, subject }} label="Invite" title={`Invite ${name}`} description="They get a notification, fill in a form and send proof. You review it before the badge goes live." confirm="Send invitation">
      <Field label="Message (optional)" hint="Shown with the invitation."><textarea name="message" rows={3} maxLength={600} className={fieldClass} /></Field>
    </ActionDialog>
  );
}

async function Suggestions({ canManage }: { canManage: boolean }) {
  const { people, employers } = await getInviteSuggestions();
  return (
    <div className="divide-y divide-[#E2E8F0]">
      <div className="border-[#E2E8F0]"><h2 className="px-5 pb-2 pt-5 text-[15px] font-bold text-[#0B1B3D]">Companies</h2><p className="px-5 pb-3 text-sm text-[#64748B]">Approved companies, ranked by hires, then by applicants they answered.</p>
        {employers.length ? <Table head={["Company", "Jobs posted", "Applicants", "Answered", "Offers and hires", ""]}>{employers.map((row) => <Row key={row.id}><Cell><RowTitle href={`/admin/companies/${row.id}`} title={row.name} /></Cell><Cell className="tabular-nums">{row.posted}</Cell><Cell className="tabular-nums">{row.applied}</Cell><Cell className="tabular-nums">{row.applied ? `${Math.round((row.answered / row.applied) * 100)}%` : "None yet"}</Cell><Cell className="tabular-nums">{row.hires}</Cell><Cell className="text-right">{canManage && <InviteButton id={row.id} subject="company" name={row.name} />}</Cell></Row>)}</Table> : <Empty title="No companies to suggest">Approved companies that have posted a job show up here.</Empty>}
      </div>
      <div className="border-[#E2E8F0]"><h2 className="px-5 pb-2 pt-5 text-[15px] font-bold text-[#0B1B3D]">People</h2><p className="px-5 pb-3 text-sm text-[#64748B]">Job seekers, ranked by how far employers took their applications.</p>
        {people.length ? <Table head={["Person", "Applications", "Shortlisted or interviewed", "Offers and hires", ""]}>{people.map((row) => <Row key={row.id}><Cell><RowTitle href={`/admin/users/${row.id}`} title={row.name ?? row.email ?? "No name yet"} detail={row.email} /></Cell><Cell className="tabular-nums">{row.applied}</Cell><Cell className="tabular-nums">{row.interviews}</Cell><Cell className="tabular-nums">{row.hires}</Cell><Cell className="text-right">{canManage && <InviteButton id={row.id} subject="account" name={row.name ?? row.email ?? "this person"} />}</Cell></Row>)}</Table> : <Empty title="No people to suggest">Job seekers who have applied for something show up here.</Empty>}
      </div>
    </div>
  );
}

export default async function BadgesPage({ searchParams }: { searchParams: SearchParams }) {
  const { can } = await requireStaff();
  const params = await searchParams;
  const view = readParam(params.view);
  const page = readPage(params.page);
  const counts = await getQueueCounts();
  const filters: Record<string, SQL | undefined> = {
    "": eq(badgeApplications.status, "submitted"),
    waiting: inArray(badgeApplications.status, ["invited", "awaiting_payment", "information_requested"]),
    decided: and(inArray(badgeApplications.status, ["approved", "rejected", "withdrawn"])),
  };
  return (
    <>
      <PageHeader title="Blue badges">Check requests, invite people and companies, and see who has the tick.</PageHeader>
      <Panel flush>
        <Toolbar><Tabs path="/admin/badges" name="view" value={view} options={[{ value: "", label: "To review", count: counts.badges }, { value: "waiting", label: "Waiting on them" }, { value: "active", label: "Has the badge" }, { value: "invite", label: "Who to invite" }, { value: "decided", label: "Decided" }]} /><Link href="/admin/payments" className="px-3 text-[13px] font-semibold text-[#1746D1] hover:underline">Payments</Link></Toolbar>
        {view === "active" ? <Holders page={page} /> : view === "invite" ? <Suggestions canManage={can("badges.manage")} /> : <Requests where={filters[view] ?? filters[""]} page={page} view={view} oldestFirst={!view} />}
      </Panel>
    </>
  );
}
