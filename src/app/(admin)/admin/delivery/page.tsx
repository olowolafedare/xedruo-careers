import type { Metadata } from "next";
import { and, count, desc, eq, inArray, ne } from "drizzle-orm";

import { retryDelivery, reviewBoard } from "@/src/features/admin/actions/delivery";
import { ActionDialog } from "@/src/features/admin/components/action-dialog";
import { Cell, Empty, Notice, PageHeader, Pager, Panel, Pill, Row, RowTitle, Table, Tabs, Toolbar } from "@/src/features/admin/components/ui";
import { formatDateTime, readPage, readParam, type SearchParams } from "@/src/features/admin/format";
import { isApplyingReady } from "@/src/lib/applications/route";
import { channelNames } from "@/src/lib/applications/source-support";
import { requireStaff } from "@/src/lib/auth/require-staff";
import { getDb } from "@/src/lib/db";
import { applicationDeliveries, applications, applicationSubmissions, companies, employerIntegrations, jobs } from "@/src/lib/db/schema";
import { isEmailReady } from "@/src/lib/email/send";

export const metadata: Metadata = { title: "Delivery" };
const PAGE_SIZE = 25;
const statuses = { failed: ["failed"], waiting: ["pending", "sending"], delivered: ["delivered"] } as const;
type View = keyof typeof statuses;

export default async function DeliveryPage({ searchParams }: { searchParams: SearchParams }) {
  const { can } = await requireStaff();
  const header = <PageHeader title="Delivery">Applications that Hireuo sends on to employers, and the recruitment systems they go to.</PageHeader>;
  if (!(await isApplyingReady())) return <>{header}<Notice tone="bad">Nobody can apply on Hireuo yet. Run drizzle/0017_on_site_applications.sql in the Neon SQL Editor.</Notice></>;

  const params = await searchParams;
  const asked = readParam(params.view);
  const view: View = asked in statuses ? (asked as View) : "failed";
  const page = readPage(params.page);
  const db = getDb();
  const where = inArray(applicationDeliveries.status, [...statuses[view]]);
  const [[{ total }], rows, boards] = await Promise.all([
    db.select({ total: count() }).from(applicationDeliveries).where(where),
    db.select({
      id: applicationDeliveries.applicationId, channel: applicationDeliveries.channel, attempts: applicationDeliveries.attempts, error: applicationDeliveries.lastError,
      next: applicationDeliveries.nextAttemptAt, at: applicationDeliveries.updatedAt, target: applicationDeliveries.target,
      name: applicationSubmissions.fullName, reference: applicationSubmissions.reference, employer: applicationSubmissions.employerName, jobId: jobs.id, title: jobs.title,
    }).from(applicationDeliveries)
      .innerJoin(applications, eq(applicationDeliveries.applicationId, applications.id))
      .innerJoin(applicationSubmissions, eq(applicationSubmissions.applicationId, applications.id))
      .innerJoin(jobs, eq(applications.jobId, jobs.id))
      .where(where).orderBy(desc(applicationDeliveries.updatedAt)).limit(PAGE_SIZE).offset((page - 1) * PAGE_SIZE),
    db.select({ id: employerIntegrations.id, provider: employerIntegrations.provider, region: employerIntegrations.region, board: employerIntegrations.board, state: employerIntegrations.importedJobs, companyId: companies.id, company: companies.name, website: companies.website, error: employerIntegrations.lastError })
      .from(employerIntegrations).innerJoin(companies, eq(employerIntegrations.companyId, companies.id))
      .where(and(ne(employerIntegrations.provider, "webhook"), ne(employerIntegrations.importedJobs, "not_requested"))).orderBy(desc(employerIntegrations.updatedAt)).limit(100),
  ]);
  const canManage = can("applications.manage");
  const address = (row: (typeof boards)[number]) => (row.provider === "greenhouse" ? `https://boards.greenhouse.io/${row.board}` : `https://jobs.${row.region === "eu" ? "eu." : ""}lever.co/${row.board}`);

  return (
    <>
      {header}
      {!isEmailReady() && <Notice tone="warning">Email is off, so applicants get their confirmation on Hireuo only and no application can go to an employer by email. Add RESEND_API_KEY and EMAIL_FROM to the Cloudflare Worker.</Notice>}
      {boards.length > 0 && (
        <Panel title="Boards for imported jobs" flush>
          <Table head={["Company", "Board", "Status", ""]}>{boards.map((row) => (
            <Row key={row.id}>
              <Cell><RowTitle href={`/admin/companies/${row.companyId}`} title={row.company} detail={row.website} /></Cell>
              <Cell><a href={address(row)} target="_blank" rel="noreferrer" className="font-semibold text-[#1746D1] hover:underline">{address(row).replace("https://", "")}</a></Cell>
              <Cell><Pill tone={row.state === "approved" ? "good" : row.state === "rejected" ? "bad" : "warning"}>{row.state === "approved" ? "Approved" : row.state === "rejected" ? "Not approved" : "Waiting for you"}</Pill></Cell>
              <Cell>{canManage && (
                <div className="flex justify-end gap-2">
                  {row.state !== "rejected" && <ActionDialog action={reviewBoard} fields={{ id: row.id, board: row.board ?? "", decision: "rejected" }} label={row.state === "approved" ? "Stop" : "Refuse"} tone="danger" title={`Keep imported jobs away from ${row.company}?`} description="Its own jobs on Hireuo still go to the system it connected." confirm="Confirm" />}
                  {row.state !== "approved" && <ActionDialog action={reviewBoard} fields={{ id: row.id, board: row.board ?? "", decision: "approved" }} label="Approve" tone="primary" title={`Is this really ${row.company}'s board?`} description="People who apply for imported jobs from this board will have their CVs sent to it. Approve only if you checked that the company owns it, for example because its own website links to it." confirm="Yes, approve" />}
                </div>
              )}</Cell>
            </Row>
          ))}</Table>
        </Panel>
      )}
      <Panel flush>
        <Toolbar><Tabs path="/admin/delivery" name="view" value={view} options={[{ value: "failed", label: "Not delivered" }, { value: "waiting", label: "Waiting" }, { value: "delivered", label: "Delivered" }]} /></Toolbar>
        {rows.length ? <Table head={["Applicant", "Job", "Goes to", view === "delivered" ? "Delivered" : "What happened", ""]}>{rows.map((row) => (
          <Row key={row.id}>
            <Cell><p className="font-semibold text-[#0B1B3D]">{row.name}</p><p className="text-xs">{row.reference}</p></Cell>
            <Cell><RowTitle href={`/admin/jobs/${row.jobId}`} title={row.title} detail={row.employer} /></Cell>
            <Cell>{channelNames[row.channel]}{row.target.email && <p className="text-xs">{row.target.email}</p>}</Cell>
            <Cell className="max-w-sm whitespace-normal">{view === "delivered" ? formatDateTime(row.at) : <>{row.error ?? "Not tried yet"}<p className="text-xs">{row.attempts} {row.attempts === 1 ? "try" : "tries"}{view === "waiting" ? `, next ${formatDateTime(row.next)}` : row.target.only ? ", the employer can't see it yet" : ", the employer can still read it on Hireuo"}</p></>}</Cell>
            <Cell>{canManage && view !== "delivered" && <ActionDialog action={retryDelivery} fields={{ id: row.id }} label="Send again" title="Send this application again?" description={`It goes to ${row.employer} with the same details and files.`} confirm="Send again" />}</Cell>
          </Row>
        ))}</Table> : <Empty title={view === "failed" ? "Everything has been delivered" : view === "waiting" ? "Nothing is waiting" : "Nothing has been sent yet"} />}
        <Pager path="/admin/delivery" page={page} pageSize={PAGE_SIZE} total={total} keep={{ view }} />
      </Panel>
    </>
  );
}
