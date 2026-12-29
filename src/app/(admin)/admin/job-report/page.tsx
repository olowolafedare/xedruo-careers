import type { Metadata } from "next";

import { DailyBars } from "@/src/features/admin/components/daily-bars";
import { CompaniesTable, JobTotals, SourcesTable } from "@/src/features/admin/components/job-stats";
import { Cell, PageHeader, Pager, Panel, Row, SearchForm, Table, Tabs, Toolbar } from "@/src/features/admin/components/ui";
import { formatDate, readPage, readParam, type SearchParams } from "@/src/features/admin/format";
import { getCompanyJobs, getJobsByDay, getJobSources, getJobTotals, getJobTrend, periods, type Period } from "@/src/features/admin/job-report";
import { requireStaff } from "@/src/lib/auth/require-staff";

export const metadata: Metadata = { title: "Job report" };

const PAGE_SIZE = 25;
const DAYS = 14;
const periodLabels: Record<Period, string> = { today: "Today", week: "7 days", month: "30 days", all: "All time" };

export default async function JobReportPage({ searchParams }: { searchParams: SearchParams }) {
  await requireStaff();
  const params = await searchParams;
  const q = readParam(params.q);
  const page = readPage(params.page);
  const period = periods.find((value) => value === readParam(params.period)) ?? "all";

  const [totals, sources, trend, byDay] = await Promise.all([getJobTotals(), getJobSources(), getJobTrend(), getJobsByDay(DAYS)]);
  const source = sources.find(({ slug }) => slug === readParam(params.source));
  const companies = await getCompanyJobs({ period, q, source: source?.slug, limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE });
  const keep = { q, source: source?.slug ?? "", period };

  return (
    <>
      <PageHeader title="Job report">How many jobs come in each day, which API or employer they come from, and how many have expired. Days follow Lagos time.</PageHeader>
      <JobTotals totals={totals} />
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="New jobs each day"><DailyBars days={trend.added} noun={["new job", "new jobs"]} /></Panel>
        <Panel title="Expired jobs each day"><DailyBars days={trend.expired} noun={["expired job", "expired jobs"]} /></Panel>
      </div>
      <Panel title="Jobs from each API" flush><SourcesTable sources={sources} /></Panel>
      <Panel title={`New jobs by day, last ${DAYS} days`} flush>
        <Table head={["Day", "New jobs", ...sources.map(({ name }) => name), "Expired"]}>
          {byDay.map((row, index) => (
            <Row key={row.day}>
              <Cell className="whitespace-nowrap font-semibold text-[#0B1B3D]">{index === 0 ? "Today" : index === 1 ? "Yesterday" : formatDate(row.date)}</Cell>
              <Cell className="font-bold tabular-nums text-[#0B1B3D]">{row.total.toLocaleString("en")}</Cell>
              {sources.map(({ id, slug }) => <Cell key={slug} className="tabular-nums">{(row.bySource.get(id) ?? 0).toLocaleString("en")}</Cell>)}
              <Cell className="tabular-nums">{row.expired.toLocaleString("en")}</Cell>
            </Row>
          ))}
        </Table>
      </Panel>
      <div id="companies" className="scroll-mt-20">
        <Panel title="Jobs from each company" flush>
          <Toolbar>
            <Tabs path="/admin/job-report" name="period" value={period} keep={{ q, source: keep.source }} options={periods.map((value) => ({ value, label: periodLabels[value] }))} />
            <SearchForm path="/admin/job-report" value={q} placeholder="Company name" keep={{ period, source: keep.source }} />
          </Toolbar>
          <div className="border-b border-[#E2E8F0] px-3 py-2">
            <Tabs path="/admin/job-report" name="source" value={keep.source} keep={{ q, period }} options={[{ value: "", label: "Every source" }, ...sources.map(({ slug, name }) => ({ value: slug, label: name }))]} />
          </div>
          <CompaniesTable rows={companies.rows} periodLabel={periodLabels[period]} emptyText={q ? "Try a different name, period or source." : "No jobs were added in this period."} />
          <Pager path="/admin/job-report" page={page} pageSize={PAGE_SIZE} total={companies.total} keep={keep} />
        </Panel>
      </div>
    </>
  );
}
