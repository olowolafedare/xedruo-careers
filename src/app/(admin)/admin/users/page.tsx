import type { Metadata } from "next";
import { and, count, desc, eq, exists, ilike, isNull, or, sql, type SQL } from "drizzle-orm";

import { Cell, Empty, PageHeader, Pager, Panel, Pill, Row, RowTitle, SearchForm, Table, Tabs, Toolbar, buttonClass } from "@/src/features/admin/components/ui";
import { formatDate, isUuid, likePattern, readPage, readParam, type SearchParams } from "@/src/features/admin/format";
import { isSuspended, personName } from "@/src/features/admin/queries";
import { VerifiedBadge } from "@/src/components/shared/verified-badge";
import { staffRoleLabels, type StaffRole } from "@/src/lib/admin/permissions";
import { requireStaff } from "@/src/lib/auth/require-staff";
import { activeBadge, getVerifiedAccountIds } from "@/src/lib/badges/store";
import { getDb } from "@/src/lib/db";
import { accounts, badges, candidateProfiles, companyMemberships, recruiterProfiles, staffRoles } from "@/src/lib/db/schema";

export const metadata: Metadata = { title: "Users" };
const PAGE_SIZE = 25;
const firstCompany = sql<string | null>`(SELECT c.name FROM hireuo_company_memberships m JOIN hireuo_companies c ON c.id = m.company_id WHERE m.account_id = hireuo_accounts.id AND m.status = 'active' ORDER BY m.created_at LIMIT 1)`;
/** Roles are listed strongest first in the database, so the smallest is the strongest. */
const topRole = sql<StaffRole | null>`(SELECT min(s.role) FROM hireuo_staff_roles s WHERE s.account_id = hireuo_accounts.id AND s.revoked_at IS NULL)`;

export default async function UsersPage({ searchParams }: { searchParams: SearchParams }) {
  const { can } = await requireStaff();
  const params = await searchParams;
  const q = readParam(params.q);
  const view = readParam(params.view);
  const page = readPage(params.page);
  const db = getDb();

  const conditions: (SQL | undefined)[] = [];
  if (q) {
    conditions.push(isUuid(q) ? eq(accounts.id, q) : or(ilike(accounts.email, likePattern(q)), ilike(candidateProfiles.fullName, likePattern(q)), ilike(recruiterProfiles.fullName, likePattern(q)), ilike(candidateProfiles.phone, likePattern(q))));
  }
  const membershipOf = db.select({ id: companyMemberships.id }).from(companyMemberships).where(and(eq(companyMemberships.accountId, accounts.id), eq(companyMemberships.status, "active")));
  const staffOf = db.select({ id: staffRoles.id }).from(staffRoles).where(and(eq(staffRoles.accountId, accounts.id), isNull(staffRoles.revokedAt)));
  if (view === "seekers") conditions.push(eq(candidateProfiles.accountId, accounts.id));
  if (view === "recruiters") conditions.push(exists(membershipOf));
  if (view === "staff") conditions.push(exists(staffOf));
  if (view === "suspended") conditions.push(isSuspended());
  if (view === "verified") conditions.push(exists(db.select({ id: badges.id }).from(badges).where(and(eq(badges.accountId, accounts.id), activeBadge()))));
  const where = and(...conditions);

  const [[{ total }], rows] = await Promise.all([
    db.select({ total: count() }).from(accounts).leftJoin(candidateProfiles, eq(candidateProfiles.accountId, accounts.id)).leftJoin(recruiterProfiles, eq(recruiterProfiles.accountId, accounts.id)).where(where),
    db
      .select({ id: accounts.id, email: accounts.email, createdAt: accounts.createdAt, name: personName, country: candidateProfiles.country, isSeeker: candidateProfiles.id, company: firstCompany, role: topRole, suspended: isSuspended().mapWith(Boolean) })
      .from(accounts)
      .leftJoin(candidateProfiles, eq(candidateProfiles.accountId, accounts.id))
      .leftJoin(recruiterProfiles, eq(recruiterProfiles.accountId, accounts.id))
      .where(where)
      .orderBy(desc(accounts.createdAt))
      .limit(PAGE_SIZE)
      .offset((page - 1) * PAGE_SIZE),
  ]);
  const verified = await getVerifiedAccountIds(rows.map(({ id }) => id));

  return (
    <>
      <PageHeader title="Users" actions={can("data.export") && <a href="/api/v1/admin/export?type=users" className={buttonClass.quiet}>Export CSV</a>}>Everyone with an account. Open one to see their profile, activity and controls.</PageHeader>
      <Panel flush>
        <Toolbar>
          <Tabs path="/admin/users" name="view" value={view} keep={{ q }} options={[{ value: "", label: "All" }, { value: "seekers", label: "Job seekers" }, { value: "recruiters", label: "Recruiters" }, { value: "verified", label: "Blue badge" }, { value: "suspended", label: "Suspended" }, { value: "staff", label: "Staff" }]} />
          <SearchForm path="/admin/users" value={q} placeholder="Name, email or phone" keep={{ view }} />
        </Toolbar>
        {rows.length ? (
          <Table head={["User", "Uses the site as", "Country", "Joined", "Status"]}>
            {rows.map((row) => (
              <Row key={row.id}>
                <Cell><RowTitle href={`/admin/users/${row.id}`} title={row.name ?? row.email ?? "No name yet"} detail={row.email ?? "No email saved"} badge={verified.has(row.id) && <VerifiedBadge />} /></Cell>
                <Cell>{[row.isSeeker && "Job seeker", row.company && `Recruiter at ${row.company}`, row.role && staffRoleLabels[row.role]].filter(Boolean).join(", ") || "Not set up yet"}</Cell>
                <Cell>{row.country ?? "Not given"}</Cell>
                <Cell className="whitespace-nowrap">{formatDate(row.createdAt)}</Cell>
                <Cell>{row.suspended ? <Pill tone="bad">Suspended</Pill> : <Pill tone="good">Active</Pill>}</Cell>
              </Row>
            ))}
          </Table>
        ) : <Empty title="No users match">Try a different search or filter.</Empty>}
        <Pager path="/admin/users" page={page} pageSize={PAGE_SIZE} total={total} keep={{ q, view }} />
      </Panel>
    </>
  );
}
