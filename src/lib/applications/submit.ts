import "server-only";

import { randomBytes, randomUUID } from "node:crypto";
import { and, count, eq, gt, inArray } from "drizzle-orm";
import { z } from "zod";

import { getDb } from "@/src/lib/db";
import {
  applicationAnswers, applicationDeliveries, applicationDocuments, applications, applicationStatusHistory, applicationSubmissions,
  candidateProfiles, companyMemberships, jobQuestions, notifications,
} from "@/src/lib/db/schema";
import { checkApplication, type ApplicationInput } from "./form";
import { getJobState } from "./job-state";
import { getApplyJob, getOwnDocuments, loadApplicationForm } from "./load";

const text = z.string().max(20_000).default("");
const inputSchema = z.object({
  job_id: z.uuid(),
  full_name: text, email: text, phone: text, location: text, linkedin_url: text, portfolio_url: text, cover_letter: text,
  resume_id: text, cover_letter_id: text,
  documents: z.record(z.string().max(100), z.string().max(100)).default({}),
  answers: z.record(z.string().max(100), z.array(z.string().max(20_000)).max(100)).default({}),
  consents: z.array(z.string().max(100)).max(20).default([]),
  agreed: z.boolean().default(false),
});

/** Stops a taken-over account or a script from flooding employers. */
const MAX_PER_DAY = 50;
const DAY_MS = 24 * 60 * 60 * 1000;
/** The first try runs straight after sending. If that is cut off, the timer picks it up after this long. */
const FIRST_RETRY_MS = 5 * 60 * 1000;

export type SubmitResult =
  | { status: 201; body: { application: { id: string; job_id: string; status: "submitted"; reference: string } } }
  | { status: 400 | 403 | 404 | 409 | 422 | 429 | 503; body: { error: string; code: string; fields?: Record<string, string> } };

function createReference() {
  const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return `HR-${[...randomBytes(8)].map((byte) => letters[byte % letters.length]).join("")}`;
}

function refuse(status: Exclude<SubmitResult["status"], 201>, code: string, error: string, fields?: Record<string, string>): SubmitResult {
  return { status, body: { error, code, ...(fields ? { fields } : {}) } };
}

const alreadyApplied = () => refuse(409, "already_applied", "You have already applied for this job");

export async function submitApplication(accountId: string, body: unknown, now = new Date()): Promise<SubmitResult> {
  const parsed = inputSchema.safeParse(body);
  if (!parsed.success) {
    const isJob = parsed.error.issues.some(({ path }) => path[0] === "job_id");
    return refuse(400, "invalid_request", isJob ? "A valid job_id is required" : "Something in the form could not be read. Check it and try again.");
  }
  const data = parsed.data;
  const db = getDb();

  const job = await getApplyJob(data.job_id);
  const state = job ? getJobState(job, now) : "hidden";
  if (!job || state !== "open") {
    return refuse(404, "job_not_open", state === "paused" ? "This employer has paused applications for now" : "This job is no longer accepting applications");
  }

  const [[profile], [existing], [recent]] = await Promise.all([
    db.select({ onboardingCompleted: candidateProfiles.onboardingCompleted }).from(candidateProfiles).where(eq(candidateProfiles.accountId, accountId)).limit(1),
    db.select({ id: applications.id }).from(applications).where(and(eq(applications.jobId, job.id), eq(applications.candidateAccountId, accountId))).limit(1),
    db.select({ total: count() }).from(applications).where(and(eq(applications.candidateAccountId, accountId), gt(applications.submittedAt, new Date(now.getTime() - DAY_MS)))),
  ]);
  if (!profile?.onboardingCompleted) return refuse(403, "candidate_profile_required", "Complete your candidate profile before applying.");
  if (existing) return alreadyApplied();
  if ((recent?.total ?? 0) >= MAX_PER_DAY) return refuse(429, "too_many", `You can send ${MAX_PER_DAY} applications a day. Try again tomorrow.`);

  const loaded = await loadApplicationForm(job);
  if (loaded.state === "closed") return refuse(404, "job_not_open", "This job is no longer accepting applications");
  if (loaded.state === "external") return refuse(409, "not_on_hireuo", "This employer doesn't take applications through Hireuo");
  if (loaded.state !== "ready") return refuse(503, "try_later", "We can't send this application right now. Nothing was sent. Try again in a few minutes.");

  const input: ApplicationInput = {
    fullName: data.full_name, email: data.email, phone: data.phone, location: data.location, linkedinUrl: data.linkedin_url, portfolioUrl: data.portfolio_url,
    coverLetter: data.cover_letter, resumeId: data.resume_id, coverLetterId: data.cover_letter_id, documents: data.documents, answers: data.answers, consents: data.consents, agreed: data.agreed,
  };
  const fileAnswers = loaded.form.questions.filter(({ type }) => type === "file").flatMap(({ key }) => input.answers[key] ?? []);
  const files = await getOwnDocuments(accountId, [input.resumeId, input.coverLetterId, ...Object.values(input.documents), ...fileAnswers]);
  // An ID document on file for a badge check must never travel with a job application.
  for (const [id, file] of files) if (file.type === "identity_document") files.delete(id);
  const { errors, application } = checkApplication(loaded.form, input, files);
  if (!application) return refuse(422, "check_form", "Check the highlighted answers and try again.", errors);

  const { route } = loaded;
  const id = randomUUID();
  const reference = createReference();
  const [ownQuestions, members] = await Promise.all([
    application.answers.length
      ? db.select({ id: jobQuestions.id }).from(jobQuestions).where(eq(jobQuestions.jobId, job.id))
      : [],
    route.inWorkspace
      ? db.select({ accountId: companyMemberships.accountId }).from(companyMemberships)
          .where(and(eq(companyMemberships.companyId, job.companyId), eq(companyMemberships.status, "active"), inArray(companyMemberships.role, ["owner", "admin", "hr_manager", "recruiter"])))
      : [],
  ]);
  const ownIds = new Set(ownQuestions.map((question) => question.id));
  const ownAnswers = application.answers.filter(({ key }) => ownIds.has(key));

  try {
    // Saved together, so there is never an application without its files, answers or delivery.
    await db.batch([
      db.insert(applications).values({ id, jobId: job.id, candidateAccountId: accountId, status: "submitted", coverLetter: application.coverLetter, submittedAt: now, updatedAt: now }),
      db.insert(applicationSubmissions).values({
        applicationId: id, reference, fullName: application.fullName, email: application.email, phone: application.phone, location: application.location,
        linkedinUrl: application.linkedinUrl, portfolioUrl: application.portfolioUrl, answers: application.answers, consents: application.consents,
        employerName: job.employer, consentAt: now,
      }),
      db.insert(applicationStatusHistory).values({ applicationId: id, oldStatus: null, newStatus: "submitted", changedBy: accountId }),
      db.insert(notifications).values([
        {
          accountId, type: "application_submitted", title: "Application received",
          message: `We have your application for ${job.title} at ${job.employer}. Reference ${reference}.`,
          entityType: "application", entityId: id, actionUrl: `/candidate/applications/${id}`,
        },
        ...members.filter((member) => member.accountId !== accountId).map((member) => ({
          accountId: member.accountId, type: "application_received", title: "New application received",
          message: `A candidate applied for ${job.title}.`, entityType: "application", entityId: id, actionUrl: "/recruiter/applicants",
        })),
      ]),
      ...(application.documents.length ? [db.insert(applicationDocuments).values(application.documents.map((document) => ({ applicationId: id, ...document })))] : []),
      ...(ownAnswers.length ? [db.insert(applicationAnswers).values(ownAnswers.map((answer) => ({ applicationId: id, jobId: job.id, questionId: answer.key, answer: answer.text })))] : []),
      ...(route.delivery ? [db.insert(applicationDeliveries).values({ applicationId: id, ...route.delivery, target: { ...route.delivery.target, only: !route.inWorkspace }, nextAttemptAt: new Date(now.getTime() + FIRST_RETRY_MS) })] : []),
    ]);
  } catch (error) {
    // The same form sent twice at the same moment.
    if (hasCode(error, "23505")) return alreadyApplied();
    throw error;
  }
  return { status: 201, body: { application: { id, job_id: job.id, status: "submitted", reference } } };
}

function hasCode(error: unknown, code: string) {
  let current = error;
  for (let depth = 0; depth < 5 && current && typeof current === "object"; depth++) {
    const value = current as { code?: unknown; cause?: unknown };
    if (value.code === code) return true;
    current = value.cause;
  }
  return false;
}
