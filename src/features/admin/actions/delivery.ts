"use server";

import { and, eq } from "drizzle-orm";

import { deliverApplication } from "@/src/lib/applications/deliver";
import { getDb } from "@/src/lib/db";
import { employerIntegrations, jobApplicationSettings, jobs } from "@/src/lib/db/schema";
import { ActionError, type ActionResult } from "../action-result";
import { readId, readText, runStaffAction } from "../run-action";

export async function retryDelivery(_: ActionResult, form: FormData) {
  return runStaffAction("applications.manage", async ({ log }) => {
    const id = readId(form);
    const status = await deliverApplication(id, { force: true });
    await log("application.resent", "application", id, { status });
    if (status === "delivered") return "Delivered to the employer";
    if (status === "sending") throw new ActionError("It is being sent right now. Check again in a few minutes.");
    throw new ActionError("It still didn't go through. Close this to see the latest reason.");
  });
}

export async function reviewBoard(_: ActionResult, form: FormData) {
  return runStaffAction("applications.manage", async ({ accountId, log }) => {
    const id = readId(form);
    const decision = form.get("decision");
    if (decision !== "approved" && decision !== "rejected") throw new ActionError("Choose a decision.");
    const board = readText(form, "board", { label: "The board", max: 100 });
    let updated: { companyId: string } | undefined;
    try {
      // The board is checked too, in case the employer changed it while this page was open.
      [updated] = await getDb().update(employerIntegrations)
        .set({ importedJobs: decision, reviewedBy: accountId, reviewedAt: new Date() })
        .where(and(eq(employerIntegrations.id, id), eq(employerIntegrations.board, board)))
        .returning({ companyId: employerIntegrations.companyId });
    } catch (error) {
      const cause = (error as { cause?: { code?: string }; code?: string });
      if (cause.code === "23505" || cause.cause?.code === "23505") throw new ActionError("Another company is already approved for this board.");
      throw error;
    }
    if (!updated) throw new ActionError("The employer has changed or removed this connection. Reload the page.");
    await log(`integration.${decision}`, "company", updated.companyId, { board });
    return decision === "approved" ? "Board approved" : "Board not approved";
  });
}

export async function saveApplicationEmail(_: ActionResult, form: FormData) {
  return runStaffAction("applications.manage", async ({ accountId, log }) => {
    const id = readId(form);
    const email = readText(form, "email", { label: "The email", max: 254 });
    if (email && !/^[^\s@<>"(),;:]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/i.test(email)) throw new ActionError("Check the email address.");
    const db = getDb();
    const [job] = await db.select({ id: jobs.id }).from(jobs).where(eq(jobs.id, id)).limit(1);
    if (!job) throw new ActionError("This job no longer exists.");
    const values = { applicationEmail: email || null, updatedBy: accountId, updatedAt: new Date() };
    await db.insert(jobApplicationSettings).values({ jobId: id, ...values }).onConflictDoUpdate({ target: jobApplicationSettings.jobId, set: values });
    await log("job.application_email", "job", id, { email: email || null });
    return email ? "Applications will be sent to this address" : "Applications are no longer sent by email";
  });
}
