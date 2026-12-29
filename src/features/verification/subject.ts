import "server-only";

import { and, eq, inArray } from "drizzle-orm";

import type { BadgeSubject } from "@/src/lib/badges/store";
import { getDb } from "@/src/lib/db";
import { companies, companyMemberships } from "@/src/lib/db/schema";

export type SubjectKind = "account" | "company";

/** Only an owner or an admin of a company may ask for its badge or pay for it. */
export async function findSubject(kind: unknown, accountId: string): Promise<{ subject: BadgeSubject; error?: undefined } | { subject?: undefined; error: string }> {
  if (kind !== "company") return { subject: { accountId } };
  const [membership] = await getDb()
    .select({ companyId: companies.id, status: companies.verificationStatus })
    .from(companyMemberships)
    .innerJoin(companies, eq(companyMemberships.companyId, companies.id))
    .where(and(eq(companyMemberships.accountId, accountId), eq(companyMemberships.status, "active"), inArray(companyMemberships.role, ["owner", "admin"])))
    .limit(1);
  if (!membership) return { error: "Only an owner or admin of the company can do this." };
  if (["suspended", "rejected"].includes(membership.status)) return { error: "Your company isn't approved on Xedruo Career, so it can't get the badge. Contact support." };
  return { subject: { companyId: membership.companyId } };
}
