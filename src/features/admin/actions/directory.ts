"use server";

import { and, desc, eq, inArray, isNull, ne } from "drizzle-orm";

import { getDb } from "@/src/lib/db";
import {
  accounts,
  adminHolds,
  companies,
  companyMemberships,
  companyVerificationReviews,
  companyVerificationStatusEnum,
  jobs,
  jobStatusHistory,
  notifications,
  sessions,
  staffRoles,
} from "@/src/lib/db/schema";
import { staffRoleLabels, staffRoleOrder, type StaffRole } from "@/src/lib/admin/permissions";
import { ActionError, type ActionResult } from "../action-result";
import { readId, readText, runStaffAction } from "../run-action";

/** Marks the jobs that a company decision paused, so approving it can bring them back. */
const COMPANY_PAUSE_NOTE = "Paused because the company was suspended or rejected";

async function activeStaffRoles(accountId: string) {
  return getDb()
    .select({ role: staffRoles.role })
    .from(staffRoles)
    .where(and(eq(staffRoles.accountId, accountId), isNull(staffRoles.revokedAt)));
}

export async function suspendAccount(_: ActionResult, form: FormData) {
  return runStaffAction("users.manage", async ({ accountId, role, log }) => {
    const id = readId(form);
    const reason = readText(form, "reason", { label: "A reason", required: true });
    if (id === accountId) throw new ActionError("You can't suspend your own account.");
    if (role !== "super_admin" && (await activeStaffRoles(id)).length) {
      throw new ActionError("Only a super admin can suspend a staff member.");
    }
    const db = getDb();
    const [hold] = await db
      .insert(adminHolds)
      .values({ entityType: "account", entityId: id, reason, placedBy: accountId })
      .onConflictDoNothing()
      .returning({ id: adminHolds.id });
    if (!hold) throw new ActionError("This account is already suspended.");
    await db.update(sessions).set({ revokedAt: new Date() }).where(and(eq(sessions.accountId, id), isNull(sessions.revokedAt)));
    await log("user.suspended", "account", id, { reason });
    return "Account suspended and signed out everywhere";
  });
}

export async function reinstateAccount(_: ActionResult, form: FormData) {
  return runStaffAction("users.manage", async ({ accountId, log }) => {
    const id = readId(form);
    const lifted = await getDb()
      .update(adminHolds)
      .set({ liftedAt: new Date(), liftedBy: accountId })
      .where(and(eq(adminHolds.entityType, "account"), eq(adminHolds.entityId, id), isNull(adminHolds.liftedAt)))
      .returning({ id: adminHolds.id });
    if (!lifted.length) throw new ActionError("This account isn't suspended.");
    await log("user.reinstated", "account", id);
    return "Account can sign in again";
  });
}

export async function signOutAccount(_: ActionResult, form: FormData) {
  return runStaffAction("users.manage", async ({ log }) => {
    const id = readId(form);
    const ended = await getDb()
      .update(sessions)
      .set({ revokedAt: new Date() })
      .where(and(eq(sessions.accountId, id), isNull(sessions.revokedAt)))
      .returning({ id: sessions.id });
    await log("user.signed_out", "account", id, { sessions: ended.length });
    return "Signed out on every device";
  });
}

export async function messageAccount(_: ActionResult, form: FormData) {
  return runStaffAction("users.manage", async ({ log }) => {
    const id = readId(form);
    const title = readText(form, "title", { label: "A title", required: true, max: 120 });
    const message = readText(form, "message", { label: "A message", required: true });
    await getDb().insert(notifications).values({ accountId: id, type: "staff_message", title, message });
    await log("user.notified", "account", id, { title });
    return "Notification sent";
  });
}

/** One role per person. Choosing "none" removes staff access. */
export async function setStaffRole(_: ActionResult, form: FormData) {
  return runStaffAction("staff.manage", async ({ accountId, log }) => {
    const db = getDb();
    const chosen = readText(form, "role", { label: "A role", required: true });
    if (chosen !== "none" && !staffRoleOrder.includes(chosen as StaffRole)) throw new ActionError("Choose a role from the list.");

    let id = "";
    if (form.get("id")) {
      id = readId(form);
    } else {
      const person = readText(form, "person", { label: "An email or account ID", required: true, max: 254 });
      const isId = /^[0-9a-f-]{36}$/i.test(person);
      const [match] = await db.select({ id: accounts.id }).from(accounts).where(isId ? eq(accounts.id, person) : eq(accounts.email, person.toLowerCase())).limit(1);
      if (!match) throw new ActionError("No account matches that. They need to sign in to Xedruo Career once first.");
      id = match.id;
    }

    const current = await activeStaffRoles(id);
    if (current.some(({ role }) => role === "super_admin") && chosen !== "super_admin") {
      const [another] = await db
        .select({ id: staffRoles.id })
        .from(staffRoles)
        .where(and(eq(staffRoles.role, "super_admin"), isNull(staffRoles.revokedAt), ne(staffRoles.accountId, id)))
        .limit(1);
      if (!another) throw new ActionError("This is the only super admin. Make someone else a super admin first.");
    }

    const revoke = db
      .update(staffRoles)
      .set({ revokedAt: new Date() })
      .where(and(eq(staffRoles.accountId, id), isNull(staffRoles.revokedAt)));
    if (chosen === "none") {
      if (!current.length) throw new ActionError("This person isn't on the staff.");
      await revoke;
      await log("staff.removed", "account", id, { was: current.map(({ role }) => role) });
      return "Staff access removed";
    }
    await db.batch([revoke, db.insert(staffRoles).values({ accountId: id, role: chosen as StaffRole, assignedBy: accountId })]);
    await log("staff.role_set", "account", id, { was: current.map(({ role }) => role), role: chosen });
    return `Now a ${staffRoleLabels[chosen as StaffRole].toLowerCase()}`;
  });
}

const companyMessages: Record<string, { title: string; message: string }> = {
  approved: { title: "Company approved", message: "Your company has been approved on Xedruo Career." },
  rejected: { title: "Company not approved", message: "Your company was not approved, so its jobs are not shown." },
  information_requested: { title: "More company details needed", message: "Xedruo needs more information about your company." },
  suspended: { title: "Company suspended", message: "Your company has been suspended and its jobs are not shown." },
};

export async function setCompanyStatus(_: ActionResult, form: FormData) {
  return runStaffAction("companies.review", async ({ accountId, log }) => {
    const id = readId(form);
    const status = String(form.get("status")) as (typeof companyVerificationStatusEnum.enumValues)[number];
    if (!["under_review", "information_requested", "approved", "rejected", "suspended"].includes(status)) throw new ActionError("Choose a decision.");
    const note = readText(form, "reason", { label: "A reason", required: ["rejected", "suspended", "information_requested"].includes(status) });

    const db = getDb();
    const now = new Date();
    const [company] = await db.select({ status: companies.verificationStatus }).from(companies).where(eq(companies.id, id)).limit(1);
    if (!company) throw new ActionError("This company no longer exists.");
    if (company.status === status) throw new ActionError("The company already has this status.");

    await db.batch([
      db
        .update(companies)
        .set({ verificationStatus: status, updatedAt: now, ...(status === "approved" ? { verifiedAt: now } : {}) })
        .where(eq(companies.id, id)),
      db.insert(companyVerificationReviews).values({ companyId: id, reviewerAccountId: accountId, previousStatus: company.status, newStatus: status, note: note || null }),
    ]);

    const wasStopped = ["rejected", "suspended"].includes(company.status);
    const isStopped = ["rejected", "suspended"].includes(status);
    if (isStopped && !wasStopped) {
      const paused = await db.update(jobs).set({ status: "paused", updatedAt: now }).where(and(eq(jobs.companyId, id), eq(jobs.status, "published"))).returning({ id: jobs.id });
      if (paused.length) {
        await db.insert(jobStatusHistory).values(paused.map((job) => ({ jobId: job.id, previousStatus: "published" as const, newStatus: "paused" as const, changedBy: accountId, note: COMPANY_PAUSE_NOTE })));
      }
    } else if (wasStopped && !isStopped) {
      await bringBackPausedJobs(id, accountId);
    }

    const notice = companyMessages[status];
    if (notice) {
      const people = await db
        .select({ accountId: companyMemberships.accountId })
        .from(companyMemberships)
        .where(and(eq(companyMemberships.companyId, id), eq(companyMemberships.status, "active"), inArray(companyMemberships.role, ["owner", "admin"])));
      if (people.length) {
        await db.insert(notifications).values(people.map((person) => ({ ...person, type: "company_review", title: notice.title, message: note ? `${notice.message} ${note}` : notice.message, actionUrl: "/recruiter/company" })));
      }
    }
    await log(`company.${status}`, "company", id, { was: company.status, note: note || undefined });
    return { approved: "Company approved", rejected: "Company rejected", suspended: "Company suspended and its live jobs paused", information_requested: "Asked for more information", under_review: "Company marked as under review" }[status as string]!;
  });
}

async function bringBackPausedJobs(companyId: string, accountId: string) {
  const db = getDb();
  const paused = await db.select({ id: jobs.id, expiresAt: jobs.expiresAt }).from(jobs).where(and(eq(jobs.companyId, companyId), eq(jobs.status, "paused")));
  const waiting = paused.filter((job) => !job.expiresAt || job.expiresAt > new Date()).map((job) => job.id);
  if (!waiting.length) return;
  // Only the jobs whose latest change was this pause, not ones the employer paused.
  const latest = await db
    .selectDistinctOn([jobStatusHistory.jobId], { jobId: jobStatusHistory.jobId, note: jobStatusHistory.note })
    .from(jobStatusHistory)
    .where(inArray(jobStatusHistory.jobId, waiting))
    .orderBy(jobStatusHistory.jobId, desc(jobStatusHistory.createdAt));
  const ids = latest.filter((row) => row.note === COMPANY_PAUSE_NOTE).map((row) => row.jobId);
  if (!ids.length) return;
  await db.batch([
    db.update(jobs).set({ status: "published", updatedAt: new Date() }).where(inArray(jobs.id, ids)),
    db.insert(jobStatusHistory).values(ids.map((jobId) => ({ jobId, previousStatus: "paused" as const, newStatus: "published" as const, changedBy: accountId, note: "Live again after the company was cleared" }))),
  ]);
}

export async function editCompany(_: ActionResult, form: FormData) {
  return runStaffAction("companies.edit", async ({ log }) => {
    const id = readId(form);
    const name = readText(form, "name", { label: "A company name", required: true, max: 160 });
    const website = readText(form, "website", { label: "The website", max: 300 });
    const description = readText(form, "description", { label: "The description", max: 2000 });
    const registrationNumber = readText(form, "registrationNumber", { label: "The registration number", max: 60 });
    const address = readText(form, "address", { label: "The address", max: 300 });
    if (website && !/^https?:\/\/\S+$/i.test(website)) throw new ActionError("The website must start with http:// or https://");
    const db = getDb();
    const [before] = await db.select({ name: companies.name }).from(companies).where(eq(companies.id, id)).limit(1);
    if (!before) throw new ActionError("This company no longer exists.");
    await db
      .update(companies)
      .set({ name, website: website || null, description: description || null, registrationNumber: registrationNumber || null, address: address || null, updatedAt: new Date() })
      .where(eq(companies.id, id));
    await log("company.edited", "company", id, before.name === name ? undefined : { was: before.name, name });
    return "Company details saved";
  });
}
