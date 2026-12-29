import type { Metadata } from "next";
import { and, asc, count, desc, eq, exists, ilike, inArray, or, type SQL } from "drizzle-orm";

import { VerifiedBadge } from "@/src/components/shared/verified-badge";
import { Cell, Empty, PageHeader, Pager, Panel, Row, RowTitle, SearchForm, StatusPill, Table, Tabs, Toolbar, buttonClass } from "@/src/features/admin/components/ui";
import { formatDate, likePattern, readPage, readParam, type SearchParams } from "@/src/features/admin/format";
import { getQueueCounts, jobCount, memberCount, waitingCompanyStatuses } from "@/src/features/admin/queries";
import { requireStaff } from "@/src/lib/auth/require-staff";
import { activeBadge, getVerifiedCompanyIds } from "@/src/lib/badges/store";
import { getDb } from "@/src/lib/db";
import { badges, companies } from "@/src/lib/db/schema";

export const metadata: Metadata = { title: "Companies" };
const PAGE_SIZE = 25;

export default async function CompaniesPage({ searchParams }: { searchParams: SearchParams }) {
  const { can } = await requireStaff();
  const params = await searchParams;
  const q = readParam(params.q);
  const view = readParam(params.view);
  const page = readPage(params.page);
  const db = getDb();

  const conditions: (SQL | undefined)[] = [];
  if (q) conditions.push(or(ilike(companies.name, likePattern(q)), ilike(companies.businessEmail, likePattern(q)), ilike(companies.registrationNumber, likePattern(q))));
  if (view === "waiting") conditions.push(inArray(companies.verificationStatus, [...waitingCompanyStatuses]));
  if (view === "asked") conditions.push(eq(companies.verificationStatus, "information_requested"));
  if (view === "approved") conditions.push(eq(companies.verificationStatus, "approved"));
  if (view === "stopped") conditions.push(inArray(companies.verificationStatus, ["rejected", "suspended"]));
  if (view === "verified") conditions.push(exists(db.select({ id: badges.id }).from(badges).where(and(eq(badges.companyId, companies.id), activeBadge()))));
  const where = and(...conditions);

  const [[{ total }], rows, counts] = await Promise.all([
    db.select({ total: count() }).from(companies).where(where),
    db.select({ id: companies.id, name: companies.name, email: companies.businessEmail, status: companies.verificationStatus, createdAt: companies.createdAt, members: memberCount, jobs: jobCount }).from(companies).where(where).orderBy(view === "waiting" ? asc(companies.createdAt) : desc(companies.createdAt)).limit(PAGE_SIZE).offset((page - 1) * PAGE_SIZE),
    getQueueCounts(),
  ]);
  const verified = await getVerifiedCompanyIds(rows.map(({ id }) => id));

  return (
    <>
      <PageHeader title="Companies" actions={can("data.export") && <a href="/api/v1/admin/export?type=companies" className={buttonClass.quiet}>Export CSV</a>}>Approve new employers, and stop the ones that break the rules.</PageHeader>
      <Panel flush>
        <Toolbar>
          <Tabs path="/admin/companies" name="view" value={view} keep={{ q }} options={[{ value: "", label: "All" }, { value: "waiting", label: "To approve", count: counts.companies }, { value: "asked", label: "Asked for details" }, { value: "approved", label: "Approved" }, { value: "verified", label: "Blue badge" }, { value: "stopped", label: "Rejected or suspended" }]} />
          <SearchForm path="/admin/companies" value={q} placeholder="Name, email or CAC number" keep={{ view }} />
        </Toolbar>
        {rows.length ? (
          <Table head={["Company", "Team", "Jobs", "Joined", "Status"]}>
            {rows.map((row) => (
              <Row key={row.id}>
                <Cell><RowTitle href={`/admin/companies/${row.id}`} title={row.name} detail={row.email} badge={verified.has(row.id) && <VerifiedBadge />} /></Cell>
                <Cell className="tabular-nums">{row.members}</Cell>
                <Cell className="tabular-nums">{row.jobs.toLocaleString("en")}</Cell>
                <Cell className="whitespace-nowrap">{formatDate(row.createdAt)}</Cell>
                <Cell><StatusPill status={row.status} /></Cell>
              </Row>
            ))}
          </Table>
        ) : <Empty title={view === "waiting" ? "No companies waiting" : "No companies match"}>{view === "waiting" ? "New employers show up here when they create a workspace." : "Try a different search or filter."}</Empty>}
        <Pager path="/admin/companies" page={page} pageSize={PAGE_SIZE} total={total} keep={{ q, view }} />
      </Panel>
    </>
  );
}
