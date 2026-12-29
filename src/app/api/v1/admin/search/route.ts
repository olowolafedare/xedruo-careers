import { NextResponse, type NextRequest } from "next/server";
import { desc, eq, ilike, or, sql } from "drizzle-orm";

import { isUuid, likePattern } from "@/src/features/admin/format";
import { personName } from "@/src/features/admin/queries";
import { withCentralAuthErrors } from "@/src/lib/auth/central-auth-response";
import { requireStaffApi } from "@/src/lib/auth/staff-api";
import { getDb } from "@/src/lib/db";
import { accounts, candidateProfiles, companies, jobs, recruiterProfiles } from "@/src/lib/db/schema";

export const GET = withCentralAuthErrors(async function GET(request: NextRequest) {
  const { response } = await requireStaffApi();
  if (response) return response;
  const q = request.nextUrl.searchParams.get("q")?.trim().slice(0, 100) ?? "";
  if (q.length < 2) return NextResponse.json({ results: [] });
  const db = getDb();
  const pattern = likePattern(q);
  const [people, employers, openings] = await Promise.all([
    db.select({ id: accounts.id, name: personName, email: accounts.email }).from(accounts).leftJoin(candidateProfiles, eq(candidateProfiles.accountId, accounts.id)).leftJoin(recruiterProfiles, eq(recruiterProfiles.accountId, accounts.id)).where(isUuid(q) ? eq(accounts.id, q) : or(ilike(accounts.email, pattern), ilike(candidateProfiles.fullName, pattern), ilike(recruiterProfiles.fullName, pattern))).limit(5),
    db.select({ id: companies.id, name: companies.name, email: companies.businessEmail }).from(companies).where(isUuid(q) ? eq(companies.id, q) : or(ilike(companies.name, pattern), ilike(companies.businessEmail, pattern))).limit(5),
    db.select({ id: jobs.id, title: jobs.title, company: sql<string>`COALESCE(${jobs.companyName}, ${companies.name})` }).from(jobs).leftJoin(companies, eq(jobs.companyId, companies.id)).where(isUuid(q) ? eq(jobs.id, q) : ilike(jobs.title, pattern)).orderBy(desc(jobs.createdAt)).limit(5),
  ]);
  return NextResponse.json({
    results: [
      ...people.map((row) => ({ href: `/admin/users/${row.id}`, title: row.name ?? row.email ?? "No name yet", detail: row.email ?? "", kind: "User" })),
      ...employers.map((row) => ({ href: `/admin/companies/${row.id}`, title: row.name, detail: row.email, kind: "Company" })),
      ...openings.map((row) => ({ href: `/admin/jobs/${row.id}`, title: row.title, detail: row.company, kind: "Job" })),
    ],
  });
});
