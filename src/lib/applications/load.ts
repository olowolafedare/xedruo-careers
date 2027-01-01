import "server-only";

import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";

import { getDb } from "@/src/lib/db";
import { candidateDocuments, companies, jobApplicationSettings, jobQuestions, jobs, type DocumentRule } from "@/src/lib/db/schema";
import { loadGreenhouseForm } from "./channels/greenhouse";
import { isLeverJobClosed, leverForm } from "./channels/lever";
import type { ApplicationForm, UploadedDocument } from "./form";
import { getApplyRoute, isApplyingReady, type ApplyRoute } from "./route";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type ApplyJob = NonNullable<Awaited<ReturnType<typeof getApplyJob>>>;

/** A job by its address or its id. */
export async function getApplyJob(slugOrId: string) {
  const [job] = await getDb()
    .select({
      id: jobs.id, slug: jobs.slug, title: jobs.title, location: jobs.location, workplaceType: jobs.workplaceType, employmentType: jobs.employmentType,
      companyId: jobs.companyId, providerId: jobs.providerId, status: jobs.status, publishedAt: jobs.publishedAt, expiresAt: jobs.expiresAt,
      applicationDeadline: jobs.applicationDeadline, applicationUrl: jobs.applicationUrl, originalJobUrl: jobs.originalJobUrl,
      employer: sql<string>`COALESCE(NULLIF(btrim(${jobs.companyName}), ''), ${companies.name})`,
    })
    .from(jobs)
    .innerJoin(companies, eq(jobs.companyId, companies.id))
    .where(UUID.test(slugOrId) ? eq(jobs.id, slugOrId) : eq(jobs.slug, slugOrId))
    .limit(1);
  return job ?? null;
}

export type LoadedForm =
  | { state: "ready"; form: ApplicationForm; route: Extract<ApplyRoute, { kind: "hireuo" }> }
  | { state: "external"; url: string | null }
  | { state: "closed" | "unreachable" | "not_ready" };

const stricter = (a: DocumentRule, b: DocumentRule): DocumentRule => (a === "required" || b === "required" ? "required" : a === "optional" || b === "optional" ? "optional" : "off");

/** The questions and documents for a job: the employer's own on Hireuo, those of their recruitment system, or both. */
export async function loadApplicationForm(job: ApplyJob): Promise<LoadedForm> {
  if (!(await isApplyingReady())) return { state: "not_ready" };
  const route = await getApplyRoute(job);
  if (route.kind === "external") return { state: "external", url: route.url };

  const { delivery } = route;
  const { board = "", postingId = "", region } = delivery?.target ?? {};
  if (!route.inWorkspace && delivery?.channel === "lever") {
    return (await isLeverJobClosed(board, postingId, region)) ? { state: "closed" } : { state: "ready", route, form: leverForm };
  }
  const greenhouse = delivery?.channel === "greenhouse" ? await loadGreenhouseForm(board, postingId) : null;
  if (greenhouse?.state === "unreachable") return { state: "unreachable" };
  if (!route.inWorkspace && greenhouse) {
    if (greenhouse.state === "ready") return { state: "ready", route, form: greenhouse.form };
    return greenhouse.state === "closed" ? { state: "closed" } : { state: "external", url: job.applicationUrl ?? job.originalJobUrl };
  }

  const db = getDb();
  const [[settings], questions] = await Promise.all([
    db.select().from(jobApplicationSettings).where(eq(jobApplicationSettings.jobId, job.id)).limit(1),
    db.select({ id: jobQuestions.id, question: jobQuestions.question, type: jobQuestions.questionType, options: jobQuestions.options, required: jobQuestions.isRequired })
      .from(jobQuestions).where(eq(jobQuestions.jobId, job.id)).orderBy(asc(jobQuestions.displayOrder)),
  ]);
  const own: ApplicationForm = {
    resume: settings?.resumeRule ?? "required",
    coverLetter: settings?.coverLetterRule ?? "optional",
    coverLetterFile: true,
    phoneRequired: false,
    fullNameParts: 1,
    documents: settings?.documents ?? [],
    imagesAllowed: true,
    questions: questions.map(({ id, question, type, options, required }) => ({
      key: id, label: question, type, required, options: (options ?? []).map((option) => ({ value: option.id, label: option.label })),
    })),
    consents: [],
  };
  if (!greenhouse) return { state: "ready", route, form: own };
  // The employer still gets it on Hireuo when their Greenhouse job is closed or asks for something we can't send.
  if (greenhouse.state !== "ready") return { state: "ready", route: { ...route, delivery: null }, form: own };
  const { form } = greenhouse;
  return {
    state: "ready", route,
    form: {
      ...form, resume: stricter(own.resume, form.resume), coverLetter: stricter(own.coverLetter, form.coverLetter),
      documents: own.documents, questions: [...own.questions, ...form.questions],
    },
  };
}

const documentFields = { id: candidateDocuments.id, name: candidateDocuments.originalName, mimeType: candidateDocuments.mimeType, sizeBytes: candidateDocuments.sizeBytes, type: sql<string>`${candidateDocuments.documentType}::text` };

/** Files the applicant can pick from, newest first. ID documents are never offered. */
export async function getReusableDocuments(accountId: string): Promise<UploadedDocument[]> {
  return getDb().select(documentFields).from(candidateDocuments)
    .where(and(eq(candidateDocuments.accountId, accountId), inArray(sql`${candidateDocuments.documentType}::text`, ["resume", "cover_letter"])))
    .orderBy(desc(candidateDocuments.createdAt)).limit(20);
}

/** Only files that belong to this person. */
export async function getOwnDocuments(accountId: string, ids: string[]) {
  const wanted = [...new Set(ids)].filter((id) => UUID.test(id));
  const rows: UploadedDocument[] = wanted.length
    ? await getDb().select(documentFields).from(candidateDocuments).where(and(eq(candidateDocuments.accountId, accountId), inArray(candidateDocuments.id, wanted)))
    : [];
  return new Map(rows.map((row) => [row.id, row]));
}

