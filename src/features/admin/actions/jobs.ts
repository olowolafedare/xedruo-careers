"use server";

import { and, eq, inArray, isNull } from "drizzle-orm";

import { getDb } from "@/src/lib/db";
import {
  adminHolds,
  companies,
  jobs,
  jobStatusEnum,
  jobStatusHistory,
  notifications,
  submittedJobs,
} from "@/src/lib/db/schema";
import { createJobSlug, missingForPublishing, publicationDates } from "@/src/features/jobs/schemas/job-schema";
import { ActionError, type ActionResult } from "../action-result";
import { readId, readText, runStaffAction } from "../run-action";

type JobStatus = (typeof jobStatusEnum.enumValues)[number];

async function loadJob(id: string) {
  const [job] = await getDb()
    .select({ id: jobs.id, title: jobs.title, description: jobs.description, status: jobs.status, createdBy: jobs.createdBy, providerId: jobs.providerId, companyStatus: companies.verificationStatus })
    .from(jobs)
    .innerJoin(companies, eq(jobs.companyId, companies.id))
    .where(eq(jobs.id, id))
    .limit(1);
  if (!job) throw new ActionError("This job no longer exists.");
  return job;
}

/** Moves the job only if nobody changed it since this page was read. */
async function moveJob(job: { id: string; status: JobStatus }, next: JobStatus, accountId: string, note: string | null) {
  const db = getDb();
  const [moved] = await db
    .update(jobs)
    .set({ status: next, updatedBy: accountId, updatedAt: new Date(), ...(next === "published" ? publicationDates() : {}) })
    .where(and(eq(jobs.id, job.id), eq(jobs.status, job.status)))
    .returning({ id: jobs.id });
  if (!moved) throw new ActionError("This job has just changed. Reload the page and look again.");
  await db.insert(jobStatusHistory).values({ jobId: job.id, previousStatus: job.status, newStatus: next, changedBy: accountId, note });
}

/** Imported jobs were not posted by a person, so there is nobody to tell. */
async function tellPoster(job: Awaited<ReturnType<typeof loadJob>>, title: string, message: string) {
  if (job.providerId) return;
  await getDb().insert(notifications).values({ accountId: job.createdBy, type: "job_review", title, message, entityType: "job", entityId: job.id, actionUrl: "/recruiter/jobs" });
}

export async function approveJob(_: ActionResult, form: FormData) {
  return runStaffAction("jobs.review", async ({ accountId, log }) => {
    const job = await loadJob(readId(form));
    if (["suspended", "rejected"].includes(job.companyStatus)) throw new ActionError("The company is suspended or rejected. Approve the company first.");
    if (job.status === "published") throw new ActionError("This job is already live.");
    const missing = missingForPublishing(job);
    if (missing.length) throw new ActionError(`This job still needs ${missing.join(" and ")}.`);
    await moveJob(job, "published", accountId, "Approved by Xedruo");
    await getDb().update(adminHolds).set({ liftedAt: new Date(), liftedBy: accountId }).where(and(eq(adminHolds.entityType, "job"), eq(adminHolds.entityId, job.id), isNull(adminHolds.liftedAt)));
    await tellPoster(job, "Job approved", `"${job.title}" is now live.`);
    await log("job.approved", "job", job.id, { title: job.title });
    return "Job approved and live";
  });
}

export async function rejectJob(_: ActionResult, form: FormData) {
  return runStaffAction("jobs.review", async ({ accountId, log }) => {
    const reason = readText(form, "reason", { label: "A reason", required: true });
    const job = await loadJob(readId(form));
    if (job.status !== "pending_review") throw new ActionError("This job isn't waiting for review.");
    await moveJob(job, "draft", accountId, `Sent back by Xedruo: ${reason}`);
    await tellPoster(job, "Job needs changes", `"${job.title}" was sent back: ${reason}`);
    await log("job.rejected", "job", job.id, { title: job.title, reason });
    return "Job sent back to the employer";
  });
}

export async function takeDownJob(_: ActionResult, form: FormData) {
  return runStaffAction("jobs.review", async ({ accountId, log }) => {
    const reason = readText(form, "reason", { label: "A reason", required: true });
    const job = await loadJob(readId(form));
    await getDb().insert(adminHolds).values({ entityType: "job", entityId: job.id, reason, placedBy: accountId }).onConflictDoNothing();
    if (job.status !== "archived") await moveJob(job, "archived", accountId, `Taken down by Xedruo: ${reason}`);
    await tellPoster(job, "Job taken down", `"${job.title}" was taken down: ${reason}`);
    await log("job.taken_down", "job", job.id, { title: job.title, reason });
    return "Job taken down";
  });
}

export async function reviewSubmission(_: ActionResult, form: FormData) {
  return runStaffAction("jobs.review", async ({ accountId, log }) => {
    const id = readId(form);
    const decision = form.get("decision") === "rejected" ? "rejected" : "under_review";
    const reason = readText(form, "reason", { label: "A reason", required: decision === "rejected" });
    const [updated] = await getDb()
      .update(submittedJobs)
      .set({ status: decision, reviewedBy: accountId, reviewedAt: new Date(), reviewNote: reason || null, updatedAt: new Date() })
      .where(and(eq(submittedJobs.id, id), inArray(submittedJobs.status, ["pending", "under_review", "approved"])))
      .returning({ title: submittedJobs.title });
    if (!updated) throw new ActionError("This submission has already been decided.");
    await log(`submission.${decision}`, "submission", id, { title: updated.title, reason: reason || undefined });
    return decision === "rejected" ? "Submission rejected" : "Marked as under review";
  });
}

export async function publishSubmission(_: ActionResult, form: FormData) {
  return runStaffAction("jobs.review", async ({ accountId, log }) => {
    const id = readId(form);
    const db = getDb();
    const [submission] = await db.select().from(submittedJobs).where(eq(submittedJobs.id, id)).limit(1);
    if (!submission || !["pending", "under_review", "approved"].includes(submission.status)) throw new ActionError("This submission has already been decided.");

    const choice = readText(form, "companyId", { label: "A company", required: true });
    let companyId = choice;
    if (choice === "new") {
      const businessEmail = submission.companyEmail ?? submission.contactEmail ?? submission.applicationEmail;
      const contactPhone = submission.companyPhone ?? submission.contactPhone;
      if (!businessEmail || !contactPhone) throw new ActionError("The submission has no email or phone number, so a company can't be created from it. Choose an existing company.");
      const [company] = await db
        .insert(companies)
        .values({ name: submission.companyName, slug: createJobSlug(submission.companyName), website: /^https?:\/\/\S+$/i.test(submission.companyWebsite ?? "") ? submission.companyWebsite : null, businessEmail, contactPhone, createdBy: accountId })
        .returning({ id: companies.id });
      companyId = company.id;
    } else {
      companyId = readId(form, "companyId");
      const [company] = await db.select({ status: companies.verificationStatus }).from(companies).where(eq(companies.id, companyId)).limit(1);
      if (!company) throw new ActionError("That company no longer exists.");
      if (["suspended", "rejected"].includes(company.status)) throw new ActionError("That company is suspended or rejected.");
    }

    // Taken first, so two people pressing Publish can't make the job twice.
    const now = new Date();
    const [claimed] = await db
      .update(submittedJobs)
      .set({ status: "published", reviewedBy: accountId, reviewedAt: now, updatedAt: now })
      .where(and(eq(submittedJobs.id, id), eq(submittedJobs.status, submission.status)))
      .returning({ id: submittedJobs.id });
    if (!claimed) throw new ActionError("Someone else has just decided this submission.");
    try {
      const [job] = await db
        .insert(jobs)
        .values({
          companyId,
          title: submission.title,
          slug: createJobSlug(submission.title),
          description: submission.description,
          requirements: submission.requirements,
          responsibilities: submission.responsibilities,
          employmentType: submission.employmentType ?? "full_time",
          workplaceType: submission.workplaceType ?? "onsite",
          location: submission.location,
          countryId: submission.countryId,
          stateId: submission.stateId,
          cityId: submission.cityId,
          salaryMin: submission.salaryMin,
          salaryMax: submission.salaryMax,
          salaryCurrency: submission.salaryCurrency,
          experienceLevel: submission.experienceLevel,
          applicationUrl: submission.applicationUrl,
          status: "published",
          ...publicationDates(now),
          createdBy: accountId,
          updatedBy: accountId,
        })
        .returning({ id: jobs.id });
      await db.update(submittedJobs).set({ publishedJobId: job.id }).where(eq(submittedJobs.id, id));
      await log("submission.published", "submission", id, { title: submission.title, jobId: job.id });
    } catch (error) {
      await db.update(submittedJobs).set({ status: submission.status }).where(and(eq(submittedJobs.id, id), isNull(submittedJobs.publishedJobId)));
      throw error;
    }
    return "Job published";
  });
}
