import { NextResponse, type NextRequest } from "next/server";
import { desc, eq } from "drizzle-orm";

import { toCsv } from "@/src/features/admin/csv";
import { personName } from "@/src/features/admin/queries";
import { writeAudit } from "@/src/lib/admin/audit";
import { withCentralAuthErrors } from "@/src/lib/auth/central-auth-response";
import { requireStaffApi } from "@/src/lib/auth/staff-api";
import { getDb } from "@/src/lib/db";
import { accounts, badgePayments, candidateProfiles, companies, recruiterProfiles } from "@/src/lib/db/schema";

const MAX_ROWS = 10_000;

const exportsByType = {
  users: () =>
    getDb()
      .select({ id: accounts.id, name: personName, email: accounts.email, phone: candidateProfiles.phone, country: candidateProfiles.country, joined: accounts.createdAt })
      .from(accounts)
      .leftJoin(candidateProfiles, eq(candidateProfiles.accountId, accounts.id))
      .leftJoin(recruiterProfiles, eq(recruiterProfiles.accountId, accounts.id))
      .orderBy(desc(accounts.createdAt))
      .limit(MAX_ROWS),
  companies: () =>
    getDb()
      .select({ id: companies.id, name: companies.name, email: companies.businessEmail, phone: companies.contactPhone, website: companies.website, registration_number: companies.registrationNumber, status: companies.verificationStatus, joined: companies.createdAt })
      .from(companies)
      .orderBy(desc(companies.createdAt))
      .limit(MAX_ROWS),
  payments: () =>
    getDb()
      .select({ reference: badgePayments.reference, provider: badgePayments.provider, plan: badgePayments.plan, amount_in_smallest_unit: badgePayments.amount, currency: badgePayments.currency, status: badgePayments.status, payer: accounts.email, paid: badgePayments.paidAt, created: badgePayments.createdAt })
      .from(badgePayments)
      .leftJoin(accounts, eq(badgePayments.payerAccountId, accounts.id))
      .orderBy(desc(badgePayments.createdAt))
      .limit(MAX_ROWS),
};

export const GET = withCentralAuthErrors(async function GET(request: NextRequest) {
  const { response, accountId } = await requireStaffApi("data.export");
  if (response) return response;
  const type = request.nextUrl.searchParams.get("type") ?? "";
  if (!Object.hasOwn(exportsByType, type)) return NextResponse.json({ error: "Unknown export" }, { status: 400 });
  const rows = await exportsByType[type as keyof typeof exportsByType]();
  await writeAudit({ actorAccountId: accountId, action: "data.exported", entityType: "export", entityId: type, details: { title: `${rows.length} ${type}` } });
  return new NextResponse(toCsv(rows), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="xedruo-${type}.csv"`, "Cache-Control": "private, no-store" },
  });
});
