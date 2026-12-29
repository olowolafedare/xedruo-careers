import type { Metadata } from "next";
import { and, asc, count, desc, eq, ilike, inArray, or, type SQL } from "drizzle-orm";

import { Cell, Empty, PageHeader, Pager, Panel, Row, RowTitle, SearchForm, StatusPill, Table, Tabs, Toolbar } from "@/src/features/admin/components/ui";
import { formatDate, humanize, likePattern, readPage, readParam, type SearchParams } from "@/src/features/admin/format";
import { waitingSubmissionStatuses } from "@/src/features/admin/queries";
import { requireStaff } from "@/src/lib/auth/require-staff";
import { getDb } from "@/src/lib/db";
import { orIfMissing } from "@/src/lib/db/missing-table";
import { submittedJobs } from "@/src/lib/db/schema";

export const metadata: Metadata = { title: "Job submissions" };
const PAGE_SIZE = 25;
const sources: Record<string, string> = { whatsapp: "WhatsApp", web_form: "Web form", api: "API" };

export default async function JobSubmissionsPage({ searchParams }: { searchParams: SearchParams }) {
  await requireStaff();
  const params = await searchParams;
  const q = readParam(params.q);
  const view = readParam(params.view);
  const page = readPage(params.page);
  const conditions: (SQL | undefined)[] = [];
  if (q) conditions.push(or(ilike(submittedJobs.title, likePattern(q)), ilike(submittedJobs.companyName, likePattern(q)), ilike(submittedJobs.location, likePattern(q))));
  if (!view) conditions.push(inArray(submittedJobs.status, [...waitingSubmissionStatuses]));
  if (view === "published") conditions.push(eq(submittedJobs.status, "published"));
  if (view === "rejected") conditions.push(inArray(submittedJobs.status, ["rejected", "archived"]));
  const where = and(...conditions);
  const db = getDb();
  const [[{ total }], rows] = await Promise.all([
    orIfMissing(db.select({ total: count() }).from(submittedJobs).where(where), [{ total: 0 }]),
    orIfMissing(db.select({ id: submittedJobs.id, title: submittedJobs.title, company: submittedJobs.companyName, location: submittedJobs.location, source: submittedJobs.source, status: submittedJobs.status, createdAt: submittedJobs.createdAt }).from(submittedJobs).where(where).orderBy(view ? desc(submittedJobs.createdAt) : asc(submittedJobs.createdAt)).limit(PAGE_SIZE).offset((page - 1) * PAGE_SIZE), []),
  ]);

  return (
    <>
      <PageHeader title="Job submissions">Jobs sent in from outside, such as WhatsApp and email. Publish the good ones under a company.</PageHeader>
      <Panel flush>
        <Toolbar>
          <Tabs path="/admin/job-submissions" name="view" value={view} keep={{ q }} options={[{ value: "", label: "Waiting" }, { value: "published", label: "Published" }, { value: "rejected", label: "Rejected" }, { value: "all", label: "All" }]} />
          <SearchForm path="/admin/job-submissions" value={q} placeholder="Title, company or location" keep={{ view }} />
        </Toolbar>
        {rows.length ? <Table head={["Job", "Location", "Came from", "Sent", "Status"]}>{rows.map((row) => <Row key={row.id}><Cell><RowTitle href={`/admin/job-submissions/${row.id}`} title={row.title} detail={row.company} /></Cell><Cell>{row.location ?? "Not given"}</Cell><Cell>{sources[row.source] ?? humanize(row.source)}</Cell><Cell className="whitespace-nowrap">{formatDate(row.createdAt)}</Cell><Cell><StatusPill status={row.status} /></Cell></Row>)}</Table> : <Empty title={view ? "Nothing here" : "No submissions waiting"}>{view ? "Try a different search or filter." : "Jobs sent in from outside show up here."}</Empty>}
        <Pager path="/admin/job-submissions" page={page} pageSize={PAGE_SIZE} total={total} keep={{ q, view }} />
      </Panel>
    </>
  );
}
