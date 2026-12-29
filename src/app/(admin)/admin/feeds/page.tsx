import type { Metadata } from "next";
import { and, count, eq, gt, isNotNull, isNull, or } from "drizzle-orm";

import { Cell, Empty, PageHeader, Panel, Pill, Row, Table } from "@/src/features/admin/components/ui";
import { formatDateTime } from "@/src/features/admin/format";
import { requireStaff } from "@/src/lib/auth/require-staff";
import { getDb } from "@/src/lib/db";
import { countries, jobProviders, jobs } from "@/src/lib/db/schema";
import { whatjobsConfig } from "@/src/lib/integrations/whatjobs/config";

export const metadata: Metadata = { title: "Job feeds" };

export default async function FeedsPage() {
  await requireStaff();
  const db = getDb();
  const live = and(eq(jobs.status, "published"), or(isNull(jobs.expiresAt), gt(jobs.expiresAt, new Date())));
  const [providers, liveCounts, activeCountries] = await Promise.all([
    db.select({ id: jobProviders.id, name: jobProviders.name, isActive: jobProviders.isActive, lastSyncedAt: jobProviders.lastSyncedAt, hours: jobProviders.syncFrequencyHours }).from(jobProviders).orderBy(jobProviders.name),
    db.select({ id: jobs.providerId, value: count() }).from(jobs).where(and(live, isNotNull(jobs.providerId))).groupBy(jobs.providerId),
    db.select({ id: countries.id, name: countries.name, code: countries.code }).from(countries).where(eq(countries.isActive, true)).orderBy(countries.name),
  ]);
  const counts = new Map(liveCounts.map((row) => [row.id, row.value]));
  return (
    <>
      <PageHeader title="Job feeds">Where imported jobs come from, and when each feed last ran.</PageHeader>
      <Panel title="Feeds" flush>{providers.length ? <Table head={["Feed", "Live jobs", "Last run", "Runs", "Status"]}>{providers.map((row) => <Row key={row.id}><Cell className="font-bold text-[#0B1B3D]">{row.name}</Cell><Cell className="tabular-nums">{(counts.get(row.id) ?? 0).toLocaleString("en")}</Cell><Cell>{formatDateTime(row.lastSyncedAt)}</Cell><Cell>Every {row.hours} hours</Cell><Cell>{row.isActive ? <Pill tone="good">On</Pill> : <Pill>Off</Pill>}</Cell></Row>)}</Table> : <Empty title="No feeds yet">A feed is added the first time it runs.</Empty>}</Panel>
      <Panel title="WhatJobs countries" flush>{activeCountries.length ? <Table head={["Country", "Code", "Publisher ID"]}>{activeCountries.map((country) => { const { isConfigured, publisherId } = whatjobsConfig.getCountryConfig(country.code); return <Row key={country.id}><Cell className="font-semibold text-[#0B1B3D]">{country.name}</Cell><Cell>{country.code}</Cell><Cell>{isConfigured ? <Pill tone="good">Set, ends in {publisherId?.slice(-4)}</Pill> : <span>Not set. Add WHATJOBS_PUBLISHER_ID_{country.code}</span>}</Cell></Row>; })}</Table> : <Empty title="No active countries" />}</Panel>
    </>
  );
}
