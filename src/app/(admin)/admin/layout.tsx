import type { Metadata } from "next";
import type { ReactNode } from "react";
import { connection } from "next/server";

import { AdminShell } from "@/src/features/admin/components/shell";
import { getQueueCounts } from "@/src/features/admin/queries";
import { staffRoleLabels } from "@/src/lib/admin/permissions";
import { requireStaff } from "@/src/lib/auth/require-staff";

export const instant = false;
export const metadata: Metadata = { title: { default: "Admin", template: "%s | Xedruo Admin" }, robots: { index: false, follow: false } };

export default async function AdminLayout({ children }: { children: ReactNode }) {
  await connection();
  const { account, user, staff } = await requireStaff();
  const counts = await getQueueCounts();
  return (
    <AdminShell counts={counts} roleLabel={staffRoleLabels[staff.role]} isSuper={staff.role === "super_admin"} email={user.email ?? account.email ?? "Signed in"}>
      {children}
    </AdminShell>
  );
}
