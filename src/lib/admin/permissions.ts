/** Who on the staff may do what. Checked on the server for every page and action. */

export const staffRoleOrder = ["super_admin", "admin", "moderator", "support"] as const;
export type StaffRole = (typeof staffRoleOrder)[number];

export const staffRoleLabels: Record<StaffRole, string> = {
  super_admin: "Super admin",
  admin: "Admin",
  moderator: "Moderator",
  support: "Support",
};

export const staffRoleDescriptions: Record<StaffRole, string> = {
  super_admin: "Everything, including staff access, prices and refunds",
  admin: "Users, companies, jobs and badge requests, including ID documents",
  moderator: "Approve or reject companies, jobs and job submissions",
  support: "Look only. Can't change anything or open ID documents",
};

const access = {
  "companies.review": ["super_admin", "admin", "moderator"],
  "companies.edit": ["super_admin", "admin"],
  "applications.manage": ["super_admin", "admin"],
  "jobs.review": ["super_admin", "admin", "moderator"],
  "users.manage": ["super_admin", "admin"],
  "badges.manage": ["super_admin", "admin"],
  "payments.manage": ["super_admin"],
  "data.export": ["super_admin", "admin"],
  "settings.manage": ["super_admin"],
  "staff.manage": ["super_admin"],
} satisfies Record<string, StaffRole[]>;

export type StaffPermission = keyof typeof access;

export function staffCan(role: StaffRole, permission: StaffPermission) {
  return (access[permission] as StaffRole[]).includes(role);
}

/** Someone can hold several roles. The strongest one counts. */
export function strongestRole(roles: StaffRole[]): StaffRole {
  return staffRoleOrder.find((role) => roles.includes(role)) ?? "support";
}
