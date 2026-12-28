import "server-only";

import { and, eq } from "drizzle-orm";

import { getDb } from "@/src/lib/db";
import { companyMemberships } from "@/src/lib/db/schema";

/** Opens the job form for someone with a company, or company setup first. */
export async function getPostJobHref(accountId: string) {
  const [membership] = await getDb()
    .select({ id: companyMemberships.id })
    .from(companyMemberships)
    .where(and(eq(companyMemberships.accountId, accountId), eq(companyMemberships.status, "active")))
    .limit(1);
  return membership ? "/recruiter/jobs/new" : "/recruiter-onboarding";
}
