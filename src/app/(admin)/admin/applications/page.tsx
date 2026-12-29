import type { Metadata } from "next";
import Link from "next/link";
import { and, count, desc, eq, ilike, inArray, or, sql, type SQL } from "drizzle-orm";

import { Cell, Empty, PageHeader, Pager, Panel, Row, RowTitle, SearchForm, StatusPill, Table, Tabs, Toolbar } from "@/src/features/admin/components/ui";
import { formatDate, likePattern, readPage, readParam, timeAgo, type SearchParams } from "@/src/features/admin/format";
import { personName } from "@/src/features/admin/queries";
import { requireStaff } from "@/src/lib/auth/require-staff";
import { getDb } from "@/src/lib/db";
import { accounts, applications, candidateProfiles, companies, jobs, recruiterProfiles } from "@/src/lib/db/schema";

export const metadata: Metadata = { title: "Applications" };
const PAGE_SIZE = 25;
const views = { new: ["submitted"], review: ["under_review", "shortlisted", "assessment"], interview: ["interview"], hired: ["offered", "hired"], closed: ["rejected", "withdrawn"] } as const;

export default async function ApplicationsPage({ searchParams }: { searchParams: SearchParams }) {
  await requireStaff();
  const params = await searchParams;
  const q = readParam(params.q);
  const view = readParam(params.view);
  const page = readPage(params.page);
  const conditions: (SQL | undefined)[] = [];
  if (q) conditions.push(or(ilike(jobs.title, likePattern(q)), ilike(companies.name, likePattern(q)), ilike(candidateProfiles.fullName, likePattern(q)), ilike(accounts.email, likePattern(q))));
  if (view in views) conditions.push(inArray(applications.status, [...views[view as keyof typeof views]]));
  const where = and(...conditions);
  const db = getDb();
  const [[{ total }], rows] = await Promise.all([
    db.select({ total: count() }).from(applications).innerJoin(jobs, eq(applications.jobId, jobs.id)).innerJoin(companies, eq(jobs.companyId, companies.id)).innerJoin(accounts, eq(applications.candidateAccountId, accounts.id)).leftJoin(candidateProfiles, eq(candidateProfiles.accountId, accounts.id)).where(where),
    db.select({ id: applications.id, status: applications.status, sentAt: applications.submittedAt, updatedAt: applications.updatedAt, personId: accounts.id, person: personName, email: accounts.email, jobId: jobs.id, title: jobs.title, companyId: companies.id, company: sql<string>`COALESCE(${jobs.companyName}, ${companies.name})` }).from(applications).innerJoin(jobs, eq(applications.jobId, jobs.id)).innerJoin(companies, eq(jobs.companyId, companies.id)).innerJoin(accounts, eq(applications.candidateAccountId, accounts.id)).leftJoin(candidateProfiles, eq(candidateProfiles.accountId, accounts.id)).leftJoin(recruiterProfiles, eq(recruiterProfiles.accountId, accounts.id)).where(where).orderBy(desc(applications.submittedAt)).limit(PAGE_SIZE).offset((page - 1) * PAGE_SIZE),
  ]);
  return (
    <>
      <PageHeader title="Applications">Who applied where, and how far they got. Employers make the decisions, so this page is for looking only.</PageHeader>
      <Panel flush>
        <Toolbar>
          <Tabs path="/admin/applications" name="view" value={view} keep={{ q }} options={[{ value: "", label: "All" }, { value: "new", label: "New" }, { value: "review", label: "In review" }, { value: "interview", label: "Interview" }, { value: "hired", label: "Offer or hired" }, { value: "closed", label: "Closed" }]} />
          <SearchForm path="/admin/applications" value={q} placeholder="Person, job or company" keep={{ view }} />
        </Toolbar>
        {rows.length ? <Table head={["Applicant", "Job", "Sent", "Last change", "Stage"]}>{rows.map((row) => <Row key={row.id}><Cell><RowTitle href={`/admin/users/${row.personId}`} title={row.person ?? row.email ?? "No name yet"} detail={row.email} /></Cell><Cell><div className="max-w-[320px]"><Link href={`/admin/jobs/${row.jobId}`} className="block truncate font-semibold text-[#0B1B3D] hover:text-[#1746D1]">{row.title}</Link><Link href={`/admin/companies/${row.companyId}`} className="block truncate text-xs hover:text-[#1746D1]">{row.company}</Link></div></Cell><Cell className="whitespace-nowrap">{formatDate(row.sentAt)}</Cell><Cell className="whitespace-nowrap">{timeAgo(row.updatedAt)}</Cell><Cell><StatusPill status={row.status} /></Cell></Row>)}</Table> : <Empty title="No applications match">Try a different search or filter.</Empty>}
        <Pager path="/admin/applications" page={page} pageSize={PAGE_SIZE} total={total} keep={{ q, view }} />
      </Panel>
    </>
  );
}
