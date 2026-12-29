import type { Metadata } from "next";
import { desc, eq, isNull } from "drizzle-orm";

import { setStaffRole } from "@/src/features/admin/actions/directory";
import { ActionDialog, Field } from "@/src/features/admin/components/action-dialog";
import { Cell, PageHeader, Panel, Row, RowTitle, Table, fieldClass } from "@/src/features/admin/components/ui";
import { formatDate } from "@/src/features/admin/format";
import { personName } from "@/src/features/admin/queries";
import { staffRoleDescriptions, staffRoleLabels, staffRoleOrder } from "@/src/lib/admin/permissions";
import { requireStaffWith } from "@/src/lib/auth/require-staff";
import { getDb } from "@/src/lib/db";
import { accounts, candidateProfiles, recruiterProfiles, staffRoles } from "@/src/lib/db/schema";

export const metadata: Metadata = { title: "Staff" };
const roleOptions = staffRoleOrder.map((role) => <option key={role} value={role}>{staffRoleLabels[role]}</option>);

export default async function StaffPage() {
  await requireStaffWith("staff.manage");
  const rows = await getDb().select({ key: staffRoles.id, id: accounts.id, email: accounts.email, name: personName, role: staffRoles.role, since: staffRoles.assignedAt }).from(staffRoles).innerJoin(accounts, eq(staffRoles.accountId, accounts.id)).leftJoin(candidateProfiles, eq(candidateProfiles.accountId, accounts.id)).leftJoin(recruiterProfiles, eq(recruiterProfiles.accountId, accounts.id)).where(isNull(staffRoles.revokedAt)).orderBy(staffRoles.role, desc(staffRoles.assignedAt));
  return (
    <>
      <PageHeader title="Staff" actions={
        <ActionDialog action={setStaffRole} fields={{}} label="Add staff" tone="primary" title="Add someone to the staff" description="They need to have signed in to Xedruo Career at least once." confirm="Add to staff">
          <Field label="Email or account ID"><input name="person" required maxLength={254} className={fieldClass} /></Field>
          <Field label="Role"><select name="role" defaultValue="moderator" className={fieldClass}>{roleOptions}</select></Field>
        </ActionDialog>
      }>Who can open this admin, and what they can do in it.</PageHeader>
      <Panel flush><Table head={["Person", "Role", "Since", ""]}>{rows.map((row) => <Row key={row.key}><Cell><RowTitle href={`/admin/users/${row.id}`} title={row.name ?? row.email ?? "No name yet"} detail={row.email} /></Cell><Cell className="font-semibold text-[#0B1B3D]">{staffRoleLabels[row.role]}</Cell><Cell className="whitespace-nowrap">{formatDate(row.since)}</Cell><Cell className="text-right"><ActionDialog action={setStaffRole} fields={{ id: row.id }} label="Change" title={`Role for ${row.name ?? row.email ?? "this person"}`} confirm="Save role"><Field label="Role"><select name="role" defaultValue={row.role} className={fieldClass}>{roleOptions}<option value="none">Remove staff access</option></select></Field></ActionDialog></Cell></Row>)}</Table></Panel>
      <Panel title="What each role can do"><dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">{staffRoleOrder.map((role) => <div key={role}><dt className="text-sm font-bold text-[#0B1B3D]">{staffRoleLabels[role]}</dt><dd className="mt-0.5 text-sm leading-6 text-[#64748B]">{staffRoleDescriptions[role]}</dd></div>)}</dl></Panel>
    </>
  );
}
