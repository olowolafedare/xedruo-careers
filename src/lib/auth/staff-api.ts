import "server-only";

import { and, eq, isNull } from "drizzle-orm";
import { NextResponse } from "next/server";

import { staffCan, strongestRole, type StaffPermission } from "../admin/permissions";
import { getDb } from "../db";
import { staffRoles } from "../db/schema";
import { requireApiUser } from "./require-api-user";

/** The staff check for API routes. Answers with a status code instead of a redirect. */
export async function requireStaffApi(permission?: StaffPermission) {
  const auth = await requireApiUser();
  if (!auth) return { response: NextResponse.json({ error: "Authentication required" }, { status: 401 }) };
  const roles = await getDb()
    .select({ role: staffRoles.role })
    .from(staffRoles)
    .where(and(eq(staffRoles.accountId, auth.account.id), isNull(staffRoles.revokedAt)));
  if (!roles.length || (permission && !staffCan(strongestRole(roles.map(({ role }) => role)), permission))) {
    return { response: NextResponse.json({ error: "Your staff role doesn't allow this" }, { status: 403 }) };
  }
  return { accountId: auth.account.id, response: null };
}
