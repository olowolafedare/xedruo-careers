import Link from "next/link";

import { formatDateTime } from "../format";
import type { getCompanyJobs, getJobSources, getJobTotals } from "../job-report";
import { Cell, Empty, Pill, Row, Table } from "./ui";

const number = (value: number) => value.toLocaleString("en");

/** Jobs coming in and going out today, next to where that leaves the site. */
export function JobTotals({ totals }: { totals: Awaited<ReturnType<typeof getJobTotals>> }) {
  const change = totals.today - totals.yesterday;
  const items = [
    { label: "New jobs today", value: totals.today, detail: change === 0 ? "Same as yesterday" : `${number(Math.abs(change))} ${change > 0 ? "more" : "fewer"} than yesterday` },
    { label: "Expired today", value: totals.expiredToday, detail: "Reached their closing date" },
    { label: "Live now", value: totals.live, detail: `${number(totals.week)} added in 7 days` },
    { label: "Expired in total", value: totals.expired, detail: `Out of ${number(totals.all)} jobs ever added` },
  ];
  return (
    <dl className="grid grid-cols-2 rounded-xl border border-[#E2E8F0] bg-white lg:grid-cols-4">
      {items.map((item, index) => (
        <div key={item.label} className={`border-[#E2E8F0] p-5 ${index % 2 ? "border-l" : ""} ${index > 1 ? "border-t lg:border-t-0" : ""} ${index === 2 ? "lg:border-l" : ""}`}>
          <dt className="text-sm text-[#64748B]">{item.label}</dt>
          <dd className="mt-1.5 text-[26px] font-extrabold leading-none tracking-tight tabular-nums text-[#0B1B3D]">{number(item.value)}</dd>
          <dd className="mt-2 text-xs text-[#64748B]">{item.detail}</dd>
        </div>
      ))}
    </dl>
  );
}

export function SourcesTable({ sources }: { sources: Awaited<ReturnType<typeof getJobSources>> }) {
  return (
    <Table head={["Job API", "Today", "7 days", "30 days", "All time", "Live now", "Expired", "Last run"]}>
      {sources.map((row) => (
        <Row key={row.slug}>
          <Cell className="whitespace-nowrap">
            <Link href={`/admin/job-report?source=${encodeURIComponent(row.slug)}#companies`} className="font-bold text-[#0B1B3D] hover:text-[#1746D1]">{row.name}</Link>
            {!row.isActive && <span className="ml-2"><Pill>Off</Pill></span>}
          </Cell>
          <Cell className="font-bold tabular-nums text-[#0B1B3D]">{number(row.today)}</Cell>
          <Cell className="tabular-nums">{number(row.week)}</Cell>
          <Cell className="tabular-nums">{number(row.month)}</Cell>
          <Cell className="tabular-nums">{number(row.all)}</Cell>
          <Cell className="tabular-nums">{number(row.live)}</Cell>
          <Cell className="tabular-nums">{number(row.expired)}</Cell>
          <Cell className="whitespace-nowrap">{row.id ? formatDateTime(row.lastSyncedAt) : "Not an API"}</Cell>
        </Row>
      ))}
    </Table>
  );
}

export function CompaniesTable({ rows, periodLabel, emptyText }: { rows: Awaited<ReturnType<typeof getCompanyJobs>>["rows"]; periodLabel: string; emptyText: string }) {
  if (!rows.length) return <Empty title="No companies to show">{emptyText}</Empty>;
  const showAll = periodLabel !== "All time";
  return (
    <Table head={["Company", periodLabel, ...(showAll ? ["All time"] : []), "Live now", "Expired", "Comes from"]}>
      {rows.map((row) => (
        <Row key={row.name ?? "unnamed"}>
          <Cell className="max-w-[280px]">
            {row.name
              ? <Link href={`/admin/jobs?q=${encodeURIComponent(row.name)}`} className="block truncate font-bold text-[#0B1B3D] hover:text-[#1746D1]">{row.name}</Link>
              : <span className="text-[#64748B]">Company not named</span>}
          </Cell>
          <Cell className="font-bold tabular-nums text-[#0B1B3D]">{number(row.added)}</Cell>
          {showAll && <Cell className="tabular-nums">{number(row.all)}</Cell>}
          <Cell className="tabular-nums">{number(row.live)}</Cell>
          <Cell className="tabular-nums">{number(row.expired)}</Cell>
          <Cell>{row.sources}</Cell>
        </Row>
      ))}
    </Table>
  );
}
