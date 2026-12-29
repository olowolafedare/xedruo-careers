import type { Metadata } from "next";
import { and, count, desc, eq, inArray, sql, sum } from "drizzle-orm";

import { markRefunded } from "@/src/features/admin/actions/badges";
import { ActionDialog } from "@/src/features/admin/components/action-dialog";
import { Cell, Empty, PageHeader, Pager, Panel, Row, RowTitle, StatusPill, Table, Tabs, Toolbar, buttonClass } from "@/src/features/admin/components/ui";
import { formatDateTime, readPage, readParam, type SearchParams } from "@/src/features/admin/format";
import { requireStaff } from "@/src/lib/auth/require-staff";
import { formatMoney, planLabel } from "@/src/lib/badges/rules";
import { getDb } from "@/src/lib/db";
import { accounts, badgeApplications, badgePayments, badges, companies } from "@/src/lib/db/schema";

export const metadata: Metadata = { title: "Payments" };
const PAGE_SIZE = 25;
const views = ["paid", "pending", "refund_due", "refunded", "failed"] as const;

export default async function PaymentsPage({ searchParams }: { searchParams: SearchParams }) {
  const { can } = await requireStaff();
  const params = await searchParams;
  const view = views.find((option) => option === readParam(params.view)) ?? "";
  const page = readPage(params.page);
  const where = view ? eq(badgePayments.status, view) : undefined;
  const db = getDb();
  const [[{ total }], rows, income, [refunds]] = await Promise.all([
    db.select({ total: count() }).from(badgePayments).where(where),
    db.select({ id: badgePayments.id, amount: badgePayments.amount, currency: badgePayments.currency, plan: badgePayments.plan, status: badgePayments.status, provider: badgePayments.provider, reference: badgePayments.reference, at: sql<Date>`COALESCE(${badgePayments.paidAt}, ${badgePayments.createdAt})`.mapWith(badgePayments.createdAt), email: accounts.email, requestId: badgePayments.applicationId, extends: badgePayments.badgeId, company: companies.name })
      .from(badgePayments).leftJoin(accounts, eq(badgePayments.payerAccountId, accounts.id)).leftJoin(badgeApplications, eq(badgePayments.applicationId, badgeApplications.id)).leftJoin(badges, eq(badgePayments.badgeId, badges.id)).leftJoin(companies, sql`${companies.id} = COALESCE(${badgeApplications.companyId}, ${badges.companyId})`)
      .where(where).orderBy(desc(badgePayments.createdAt)).limit(PAGE_SIZE).offset((page - 1) * PAGE_SIZE),
    db.select({ currency: badgePayments.currency, all: sum(badgePayments.amount).mapWith(Number), month: sql<number>`COALESCE(sum(${badgePayments.amount}) FILTER (WHERE ${badgePayments.paidAt} > now() - interval '30 days'), 0)`.mapWith(Number) }).from(badgePayments).where(eq(badgePayments.status, "paid")).groupBy(badgePayments.currency),
    db.select({ value: count() }).from(badgePayments).where(and(inArray(badgePayments.status, ["refund_due"]))),
  ]);
  return (
    <>
      <PageHeader title="Payments" actions={can("data.export") && <a href="/api/v1/admin/export?type=payments" className={buttonClass.quiet}>Export CSV</a>}>
        {income.length ? income.map((row) => `${formatMoney(row.all, row.currency)} from badges so far, ${formatMoney(row.month, row.currency)} in the last 30 days.`).join(" ") : "Money from paid badges shows up here."}
      </PageHeader>
      <Panel flush>
        <Toolbar><Tabs path="/admin/payments" name="view" value={view} options={[{ value: "", label: "All" }, { value: "paid", label: "Paid" }, { value: "pending", label: "Not finished" }, { value: "refund_due", label: "Refund due", count: refunds.value }, { value: "refunded", label: "Refunded" }, { value: "failed", label: "Failed" }]} /></Toolbar>
        {rows.length ? <Table head={["Paid by", "Amount", "Plan", "How", "When", "Status", ""]}>{rows.map((row) => <Row key={row.id}><Cell><RowTitle href={row.requestId ? `/admin/badges/${row.requestId}` : undefined} title={row.company ?? row.email ?? "Deleted account"} detail={row.reference.replace("transfer:", "")} /></Cell><Cell className="whitespace-nowrap font-bold tabular-nums text-[#0B1B3D]">{formatMoney(row.amount, row.currency)}</Cell><Cell className="whitespace-nowrap">{planLabel(row.plan)}{row.extends ? ", extension" : ""}</Cell><Cell className="whitespace-nowrap">{row.provider === "paystack" ? "Paystack" : "Bank transfer"}</Cell><Cell className="whitespace-nowrap">{formatDateTime(row.at)}</Cell><Cell><StatusPill status={row.status} label={row.status === "pending" ? "Not finished" : undefined} /></Cell><Cell className="text-right">{row.status === "refund_due" && can("payments.manage") && <ActionDialog action={markRefunded} fields={{ id: row.id }} label="Mark refunded" title="Has the money gone back?" description="This only updates the record. Send the refund in Paystack or at your bank first." confirm="Yes, mark refunded" />}</Cell></Row>)}</Table> : <Empty title="No payments here" />}
        <Pager path="/admin/payments" page={page} pageSize={PAGE_SIZE} total={total} keep={{ view }} />
      </Panel>
    </>
  );
}
