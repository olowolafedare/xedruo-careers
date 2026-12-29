import "server-only";

import { refresh } from "next/cache";

import { writeAudit } from "@/src/lib/admin/audit";
import type { StaffPermission } from "@/src/lib/admin/permissions";
import { requireStaff } from "@/src/lib/auth/require-staff";
import { ActionError, type ActionResult } from "./action-result";

type Context = {
  accountId: string;
  role: Awaited<ReturnType<typeof requireStaff>>["staff"]["role"];
  log: (action: string, entityType: string, entityId: string, details?: Record<string, unknown>) => Promise<void>;
};

/** Every admin action goes through here: check the role, do the work, reload the page. */
export async function runStaffAction(
  permission: StaffPermission,
  work: (context: Context) => Promise<string>,
): Promise<ActionResult> {
  const { account, staff, can } = await requireStaff();
  if (!can(permission)) return { error: "Your staff role doesn't allow this." };
  try {
    const ok = await work({
      accountId: account.id,
      role: staff.role,
      log: (action, entityType, entityId, details) =>
        writeAudit({ actorAccountId: account.id, action, entityType, entityId, details }),
    });
    refresh();
    return { ok };
  } catch (error) {
    if (error instanceof ActionError) return { error: error.message };
    console.error("Admin action failed:", error);
    return { error: "That didn't work. Nothing was confirmed as changed, so reload the page and check before trying again." };
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function readId(form: FormData, name = "id") {
  const value = form.get(name);
  if (typeof value !== "string" || !UUID.test(value)) throw new ActionError("Something is missing. Reload the page and try again.");
  return value;
}

export function readText(form: FormData, name: string, options: { label: string; required?: boolean; max?: number }) {
  const value = form.get(name);
  const text = typeof value === "string" ? value.trim() : "";
  if (!text && options.required) throw new ActionError(`${options.label} is required.`);
  if (text.length > (options.max ?? 1000)) throw new ActionError(`${options.label} is too long.`);
  return text;
}
