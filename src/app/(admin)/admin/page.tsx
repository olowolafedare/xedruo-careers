import Link from "next/link";
import { ChevronRight } from "lucide-react";

import { ActivityList } from "@/src/features/admin/components/activity-list";
import { DailyBars } from "@/src/features/admin/components/daily-bars";
import { CompaniesTable, JobTotals, SourcesTable } from "@/src/features/admin/components/job-stats";
import { Notice, PageHeader, Panel } from "@/src/features/admin/components/ui";
import { readParam, timeAgo, type SearchParams } from "@/src/features/admin/format";
import { getCompanyJobs, getJobSources, getJobTotals, getJobTrend } from "@/src/features/admin/job-report";
import { getActivity, getOverview, getQueueCounts } from "@/src/features/admin/queries";
import { requireStaff } from "@/src/lib/auth/require-staff";
import { isPaystackReady } from "@/src/lib/badges/paystack";
import { getSiteSettings } from "@/src/lib/admin/settings";

/** The road from applying to being hired. Each application is counted once, where it is now. */
const stages = [
  { label: "Applied", statuses: ["submitted"] },
  { label: "In review", statuses: ["under_review", "shortlisted", "assessment"] },
  { label: "Interview", statuses: ["interview"] },
  { label: "Offer or hired", statuses: ["offered", "hired"] },
  { label: "Closed", statuses: ["rejected", "withdrawn"] },
];

function dueText(date: Date | null) {
  if (!date) return "Waiting";
  return date < new Date() ? `Overdue, was due ${timeAgo(date)}` : `Due ${timeAgo(date)}`;
}

export default async function AdminPage({ searchParams }: { searchParams: SearchParams }) {
  const { can, staff } = await requireStaff();
  const [params, overview, counts, activity, settings, jobTotals, jobSources, jobTrend, topCompanies] = await Promise.all([
    searchParams, getOverview(), getQueueCounts(), getActivity({ limit: 8 }), getSiteSettings(),
    getJobTotals(), getJobSources(), getJobTrend(), getCompanyJobs({ period: "all", limit: 8 }),
  ]);
  const queues = [
    { label: "Blue badge requests", href: "/admin/badges", total: counts.badges, next: overview.nextBadges.map((row) => ({ href: `/admin/badges/${row.id}`, title: row.name ?? "Unnamed", detail: dueText(row.dueAt), late: Boolean(row.dueAt && row.dueAt < new Date()) })) },
    { label: "Companies to approve", href: "/admin/companies?view=waiting", total: counts.companies, next: overview.nextCompanies.map((row) => ({ href: `/admin/companies/${row.id}`, title: row.name, detail: `Joined ${timeAgo(row.createdAt)}`, late: false })) },
    { label: "Jobs to approve", href: "/admin/jobs?view=waiting", total: counts.jobs, next: overview.nextJobs.map((row) => ({ href: `/admin/jobs/${row.id}`, title: row.title, detail: `Sent ${timeAgo(row.updatedAt)}`, late: false })) },
  ];
  const stageTotals = stages.map((stage) => ({ ...stage, value: overview.stages.filter((row) => stage.statuses.includes(row.status)).reduce((sum, row) => sum + row.value, 0) }));
  const most = Math.max(1, ...stageTotals.map((stage) => stage.value));
  const totals = [
    { label: "Users", value: overview.people, href: "/admin/users" },
    { label: "Companies", value: overview.companyTotal, href: "/admin/companies" },
    { label: "Live jobs", value: overview.live, detail: `${overview.ownLive.toLocaleString("en")} posted by employers here`, href: "/admin/jobs?view=live" },
    { label: "Applications", value: overview.applicationTotal, href: "/admin/applications" },
  ];

  return (
    <>
      <PageHeader title="Overview">What needs a decision, and how the site is doing.</PageHeader>
      {readParam(params.denied) && <Notice tone="warning">Your staff role can’t open that page. A super admin can change your role.</Notice>}
      {overview.refunds > 0 && can("payments.manage") && <Notice tone="warning"><Link href="/admin/payments?view=refund_due" className="font-bold underline">{overview.refunds} {overview.refunds === 1 ? "payment needs" : "payments need"} a refund</Link></Notice>}
      {staff.role === "super_admin" && settings.badges.paidEnabled && !isPaystackReady() && !settings.badges.transferInstructions && <Notice tone="warning">The badge is on sale, but nobody can pay yet. Add your Paystack key or bank transfer instructions. <Link href="/admin/settings" className="font-bold underline">Open settings</Link></Notice>}

      <section aria-label="Waiting for a decision" className="grid overflow-hidden rounded-xl bg-[#0B1B3D] text-white lg:grid-cols-3">
        {queues.map((queue, index) => (
          <div key={queue.label} className={`flex flex-col p-5 ${index ? "border-t border-white/10 lg:border-l lg:border-t-0" : ""}`}>
            <Link href={queue.href} className="group flex items-end justify-between gap-3">
              <span><span className={`block text-4xl font-extrabold leading-none tabular-nums ${queue.total ? "text-[#F5B83D]" : "text-[#5D719E]"}`}>{queue.total}</span><span className="mt-2 block text-sm font-semibold text-[#C7D3EE] group-hover:text-white">{queue.label}</span></span>
              <ChevronRight size={18} aria-hidden="true" className="mb-0.5 text-[#8FA3CC] group-hover:text-white" />
            </Link>
            <ul className="mt-4 space-y-0.5">
              {queue.next.map((item) => (
                <li key={item.href}><Link href={item.href} className="-mx-2 flex items-baseline justify-between gap-3 rounded-md px-2 py-1.5 text-[13px] hover:bg-white/10"><span className="truncate font-semibold">{item.title}</span><span className={`shrink-0 text-xs ${item.late ? "font-semibold text-[#FFB4A8]" : "text-[#8FA3CC]"}`}>{item.detail}</span></Link></li>
              ))}
              {!queue.next.length && <li className="py-1.5 text-[13px] text-[#8FA3CC]">Nothing waiting</li>}
            </ul>
          </div>
        ))}
      </section>

      <section aria-label="Totals" className="grid grid-cols-2 rounded-xl border border-[#E2E8F0] bg-white lg:grid-cols-4">
        {totals.map((item, index) => (
          <Link key={item.label} href={item.href} className={`group border-[#E2E8F0] p-5 ${index % 2 ? "border-l" : ""} ${index > 1 ? "border-t lg:border-t-0" : ""} ${index === 2 ? "lg:border-l" : ""}`}>
            <p className="text-sm text-[#64748B] group-hover:text-[#1746D1]">{item.label}</p>
            <p className="mt-1.5 text-[26px] font-extrabold leading-none tracking-tight text-[#0B1B3D]">{item.value.toLocaleString("en")}</p>
            {item.detail && <p className="mt-2 text-xs text-[#64748B]">{item.detail}</p>}
          </Link>
        ))}
      </section>

      <section aria-labelledby="jobs-heading" className="space-y-4">
        <div className="flex items-end justify-between gap-4">
          <h2 id="jobs-heading" className="text-lg font-extrabold tracking-tight text-[#0B1B3D]">Jobs coming in</h2>
          <Link href="/admin/job-report" className="text-[13px] font-semibold text-[#1746D1] hover:underline">Open job report</Link>
        </div>
        <JobTotals totals={jobTotals} />
        <div className="grid gap-6 lg:grid-cols-2">
          <Panel title="New jobs each day"><DailyBars days={jobTrend.added} noun={["new job", "new jobs"]} /></Panel>
          <Panel title="Expired jobs each day"><DailyBars days={jobTrend.expired} noun={["expired job", "expired jobs"]} /></Panel>
        </div>
        <Panel title="Jobs from each API" flush><SourcesTable sources={jobSources} /></Panel>
        <Panel title="Companies with the most jobs" flush action={<Link href="/admin/job-report#companies" className="text-[13px] font-semibold text-[#1746D1] hover:underline">See all {topCompanies.total.toLocaleString("en")}</Link>}>
          <CompaniesTable rows={topCompanies.rows} periodLabel="All time" emptyText="Companies show up here once a job goes live." />
        </Panel>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="New users"><DailyBars days={overview.signups} noun={["sign-up", "sign-ups"]} /></Panel>
        <Panel title="Applications sent"><DailyBars days={overview.applied} noun={["application", "applications"]} /></Panel>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Panel title="Latest staff activity" flush action={<Link href="/admin/activity" className="text-[13px] font-semibold text-[#1746D1] hover:underline">See all</Link>}><ActivityList rows={activity} /></Panel>
        <Panel title="Where applications are now">
          <ul className="space-y-4">
            {stageTotals.map((stage) => (
              <li key={stage.label}>
                <div className="flex justify-between text-sm"><span className="text-[#475569]">{stage.label}</span><span className="font-bold tabular-nums text-[#0B1B3D]">{stage.value.toLocaleString("en")}</span></div>
                <div className="mt-1.5 h-2 overflow-hidden rounded bg-slate-100"><div className={`h-full rounded ${stage.label === "Closed" ? "bg-[#94A3B8]" : "bg-[#1746D1] dark:bg-[#5C8BFF]"}`} style={{ width: `${(stage.value / most) * 100}%` }} /></div>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </>
  );
}
