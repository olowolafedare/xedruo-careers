import type { Metadata } from "next";
import { count, like, or, type SQL } from "drizzle-orm";

import { ActivityList } from "@/src/features/admin/components/activity-list";
import { PageHeader, Pager, Panel, Tabs, Toolbar } from "@/src/features/admin/components/ui";
import { readPage, readParam, type SearchParams } from "@/src/features/admin/format";
import { getActivity } from "@/src/features/admin/queries";
import { requireStaff } from "@/src/lib/auth/require-staff";
import { getDb } from "@/src/lib/db";
import { auditLogs } from "@/src/lib/db/schema";

export const metadata: Metadata = { title: "Activity log" };
const PAGE_SIZE = 50;
const starts = (...prefixes: string[]) => or(...prefixes.map((prefix) => like(auditLogs.action, `${prefix}.%`)));
const filters: Record<string, SQL | undefined> = { users: starts("user", "profile"), companies: starts("company"), jobs: starts("job", "submission"), badges: starts("badge", "payment"), admin: starts("staff", "settings", "data") };

export default async function ActivityPage({ searchParams }: { searchParams: SearchParams }) {
  await requireStaff();
  const params = await searchParams;
  const view = readParam(params.view);
  const page = readPage(params.page);
  const where = filters[view];
  const [[{ total }], rows] = await Promise.all([getDb().select({ total: count() }).from(auditLogs).where(where), getActivity({ limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE, where })]);
  return (
    <>
      <PageHeader title="Activity log">Who did what, and when. Nobody can edit or delete these lines from the admin.</PageHeader>
      <Panel flush>
        <Toolbar><Tabs path="/admin/activity" name="view" value={view} options={[{ value: "", label: "Everything" }, { value: "users", label: "Users" }, { value: "companies", label: "Companies" }, { value: "jobs", label: "Jobs" }, { value: "badges", label: "Badges and payments" }, { value: "admin", label: "Staff and settings" }]} /></Toolbar>
        <ActivityList rows={rows} exact />
        <Pager path="/admin/activity" page={page} pageSize={PAGE_SIZE} total={total} keep={{ view }} />
      </Panel>
    </>
  );
}
