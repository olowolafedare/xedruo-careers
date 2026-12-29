import { cache } from "react";
import { redirect } from "next/navigation";
import { and, eq, isNull } from "drizzle-orm";

import { requireUser } from "./require-user";
import { staffCan, strongestRole, type StaffPermission } from "../admin/permissions";
import { getDb } from "../db";
import { staffRoles } from "../db/schema";

export const requireStaff = cache(async function requireStaff() {
  const { account, user } = await requireUser("/admin");

  const assignments = await getDb()
    .select({
      role: staffRoles.role,
    })
    .from(staffRoles)
    .where(
      and(
        eq(staffRoles.accountId, account.id),
        isNull(staffRoles.revokedAt),
      ),
    )
    .limit(20);

  if (assignments.length === 0) {
    redirect("/admin-access");
  }

  const roles = assignments.map((assignment) => assignment.role);
  const role = strongestRole(roles);

  return {
    account,
    user,
    staff: { role, roles },
    can: (permission: StaffPermission) => staffCan(role, permission),
  };
});

/** For a page that only some of the staff may open. */
export async function requireStaffWith(permission: StaffPermission) {
  const current = await requireStaff();
  if (!current.can(permission)) redirect("/admin?denied=1");
  return current;
}
