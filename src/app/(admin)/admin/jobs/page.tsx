import type { Metadata } from "next";
import { and, asc, count, desc, eq, ilike, inArray, isNotNull, isNull, or, sql, type SQL } from "drizzle-orm";

import { Cell, Empty, PageHeader, Pager, Panel, Row, RowTitle, SearchForm, StatusPill, Table, Tabs, Toolbar } from "@/src/features/admin/components/ui";
import { formatDate, likePattern, readPage, readParam, type SearchParams } from "@/src/features/admin/format";
import { getQueueCounts } from "@/src/features/admin/queries";
import { requireStaff } from "@/src/lib/auth/require-staff";
import { getDb } from "@/src/lib/db";
import { companies, jobProviders, jobs } from "@/src/lib/db/schema";
import { getSiteSettings } from "@/src/lib/admin/settings";

export const metadata: Metadata = { title: "Jobs" };
const PAGE_SIZE = 25;

export default async function JobsPage({ searchParams }: { searchParams: SearchParams }) {
  await requireStaff();
  const params = await searchParams;
  const q = readParam(params.q);
  const view = readParam(params.view);
  const page = readPage(params.page);
  const db = getDb();

  const conditions: (SQL | undefined)[] = [];
  if (q) conditions.push(or(ilike(jobs.title, likePattern(q)), ilike(jobs.companyName, likePattern(q)), ilike(companies.name, likePattern(q))));
  if (view === "waiting") conditions.push(eq(jobs.status, "pending_review"));
  if (view === "live") conditions.push(eq(jobs.status, "published"));
  if (view === "own") conditions.push(isNull(jobs.providerId));
  if (view === "imported") conditions.push(isNotNull(jobs.providerId));
  if (view === "stopped") conditions.push(eq(jobs.status, "archived"));
  if (view === "closed") conditions.push(inArray(jobs.status, ["closed", "paused", "draft"]));
  const where = and(...conditions);

  const [[{ total }], rows, counts, settings] = await Promise.all([
    db.select({ total: count() }).from(jobs).leftJoin(companies, eq(jobs.companyId, companies.id)).where(where),
    db
      .select({ id: jobs.id, title: jobs.title, status: jobs.status, createdAt: jobs.createdAt, expiresAt: jobs.expiresAt, company: sql<string>`COALESCE(${jobs.companyName}, ${companies.name})`, source: jobProviders.name, applicants: sql<number>`(SELECT count(*)::int FROM hireuo_applications a WHERE a.job_id = hireuo_jobs.id)` })
      .from(jobs)
      .leftJoin(companies, eq(jobs.companyId, companies.id))
      .leftJoin(jobProviders, eq(jobs.providerId, jobProviders.id))
      .where(where)
      .orderBy(view === "waiting" ? asc(jobs.updatedAt) : desc(jobs.createdAt))
      .limit(PAGE_SIZE)
      .offset((page - 1) * PAGE_SIZE),
    getQueueCounts(),
    getSiteSettings(),
  ]);

  return (
    <>
      <PageHeader title="Jobs">Every job on the site, from employers here and from the job feeds.</PageHeader>
      <Panel flush>
        <Toolbar>
          <Tabs path="/admin/jobs" name="view" value={view} keep={{ q }} options={[{ value: "", label: "All" }, { value: "waiting", label: "To approve", count: counts.jobs }, { value: "live", label: "Live" }, { value: "own", label: "From employers" }, { value: "imported", label: "Imported" }, { value: "closed", label: "Not live" }, { value: "stopped", label: "Taken down" }]} />
          <SearchForm path="/admin/jobs" value={q} placeholder="Job title or company" keep={{ view }} />
        </Toolbar>
        {rows.length ? (
          <Table head={["Job", "Source", "Applicants", "Created", "Closes", "Status"]}>
            {rows.map((row) => (
              <Row key={row.id}>
                <Cell><RowTitle href={`/admin/jobs/${row.id}`} title={row.title} detail={row.company} /></Cell>
                <Cell>{row.source ?? "Employer"}</Cell>
                <Cell className="tabular-nums">{row.applicants}</Cell>
                <Cell className="whitespace-nowrap">{formatDate(row.createdAt)}</Cell>
                <Cell className="whitespace-nowrap">{row.expiresAt ? formatDate(row.expiresAt) : "Not set"}</Cell>
                <Cell><StatusPill status={row.status} label={row.status === "archived" ? "Taken down" : row.status === "published" ? "Live" : undefined} /></Cell>
              </Row>
            ))}
          </Table>
        ) : <Empty title={view === "waiting" ? "No jobs waiting" : "No jobs match"}>{view === "waiting" && settings.jobs.review === "off" ? "Jobs go live without review at the moment. A super admin can turn review on in Settings." : view === "waiting" ? "Jobs show up here when an employer publishes one." : "Try a different search or filter."}</Empty>}
        <Pager path="/admin/jobs" page={page} pageSize={PAGE_SIZE} total={total} keep={{ q, view }} />
      </Panel>
    </>
  );
}
