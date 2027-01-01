import type { Metadata } from "next";
import { and, count, eq, gt, isNotNull, isNull, or } from "drizzle-orm";

import { ActionDialog } from "@/src/features/admin/components/action-dialog";
import { updateHeadcountJobs } from "@/src/features/admin/actions/feeds";
import { Cell, Empty, Facts, Notice, PageHeader, Panel, Pill, Row, Table } from "@/src/features/admin/components/ui";
import { formatDateTime } from "@/src/features/admin/format";
import { sourceSupport } from "@/src/lib/applications/source-support";
import { requireStaff } from "@/src/lib/auth/require-staff";
import { getDb } from "@/src/lib/db";
import { jobProviders, jobs } from "@/src/lib/db/schema";
import { isHeadcountConfigured } from "@/src/lib/integrations/headcountlabs/client";
import { getHeadcountStatus } from "@/src/lib/integrations/headcountlabs/sync";

export const metadata: Metadata = { title: "Job feeds" };

export default async function FeedsPage() {
  const { can } = await requireStaff();
  const db = getDb();
  const live = and(eq(jobs.status, "published"), or(isNull(jobs.expiresAt), gt(jobs.expiresAt, new Date())));
  const [allProviders, liveCounts, { lastRun, runningSince, cutOff, recordsThisMonth }] = await Promise.all([
    db.select({ id: jobProviders.id, name: jobProviders.name, isActive: jobProviders.isActive, lastSyncedAt: jobProviders.lastSyncedAt, hours: jobProviders.syncFrequencyHours }).from(jobProviders).orderBy(jobProviders.name),
    db.select({ id: jobs.providerId, value: count() }).from(jobs).where(and(live, isNotNull(jobs.providerId))).groupBy(jobs.providerId),
    getHeadcountStatus(),
  ]);
  const counts = new Map(liveCounts.map((row) => [row.id, row.value]));
  // A feed that is switched off and has no jobs left is history.
  const providers = allProviders.filter((row) => row.isActive || counts.get(row.id));
  const hasKey = isHeadcountConfigured();
  const hasTimerSecret = Boolean(process.env.CRON_SECRET?.trim());
  return (
    <>
      <PageHeader title="Job feeds">Where imported jobs come from, and when each feed last ran.</PageHeader>
      <Panel title="Feeds" flush>{providers.length ? <Table head={["Feed", "Live jobs", "Last run", "Runs", "Status"]}>{providers.map((row) => <Row key={row.id}><Cell className="font-bold text-[#0B1B3D]">{row.name}</Cell><Cell className="tabular-nums">{(counts.get(row.id) ?? 0).toLocaleString("en")}</Cell><Cell>{formatDateTime(row.lastSyncedAt)}</Cell><Cell>Every {row.hours} hours</Cell><Cell>{row.isActive ? <Pill tone="good">On</Pill> : <Pill>Off</Pill>}</Cell></Row>)}</Table> : <Empty title="No feeds yet">A feed is added the first time it runs.</Empty>}</Panel>
      <Panel
        title="Headcount Labs"
        action={can("settings.manage") && hasKey && <ActionDialog action={updateHeadcountJobs} fields={{}} label="Update now" tone="primary" title="Fetch jobs now?" description="Each update adds up to about 380 jobs and carries on from the last one. Keep this page open until it finishes." confirm="Fetch jobs" />}
      >
        <div className="space-y-4">
          {!hasKey && <Notice tone="bad">No jobs can be fetched. Add your API key to the Cloudflare Worker as a secret named HEADCOUNTLABS_API_KEY.</Notice>}
          {!hasTimerSecret && <Notice tone="bad">Jobs don&apos;t update by themselves. Add a secret named CRON_SECRET to the Cloudflare Worker.</Notice>}
          {runningSince && <Notice tone="info">An update is running. It started {formatDateTime(runningSince)}.</Notice>}
          {cutOff && <Notice tone="warning">The last update was cut off before it finished. The jobs it saved are kept, and the next update carries on from there.</Notice>}
          {lastRun?.errors.map((error) => <Notice key={error} tone="warning">{error}</Notice>)}
          <Facts items={[
            ["API key", hasKey ? "Set" : "Not set"],
            ["Automatic updates", hasTimerSecret ? "Every 2 hours" : "Off"],
            ["Last run", lastRun ? formatDateTime(new Date(lastRun.at)) : "None finished yet"],
            ["Added and updated", lastRun && `${lastRun.created.toLocaleString("en")} added, ${lastRun.updated.toLocaleString("en")} updated`],
            ["Free records used this month", `${recordsThisMonth.toLocaleString("en")} of 100,000`],
            ["Left out", lastRun && `${lastRun.notUsable.toLocaleString("en")} with missing details, ${lastRun.duplicates.toLocaleString("en")} already here`],
          ]} />
        </div>
      </Panel>
      <Panel title="Which sources can take applications on Hireuo" flush>
        <Table head={["Source", "On Hireuo", "How it works"]}>{sourceSupport.map((row) => <Row key={row.name}><Cell className="align-top font-bold text-[#0B1B3D]">{row.name}</Cell><Cell className="align-top"><Pill tone={row.tone}>{row.answer}</Pill></Cell><Cell className="min-w-80 max-w-2xl whitespace-normal leading-6">{row.detail}</Cell></Row>)}</Table>
      </Panel>
    </>
  );
}
