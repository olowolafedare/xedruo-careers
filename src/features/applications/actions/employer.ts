"use server";

import { randomBytes, randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { refresh } from "next/cache";
import { z } from "zod";

import { requireRecruiter } from "@/src/app/recruiter/_lib/context";
import { isOwnJob } from "@/src/app/recruiter/_lib/own-jobs";
import { writeAudit } from "@/src/lib/admin/audit";
import { isBoardName, isPostingId, parseAtsUrl } from "@/src/lib/applications/ats-url";
import { getWebhookProblem } from "@/src/lib/applications/channels/webhook";
import { encryptToken } from "@/src/lib/auth/token-crypto";
import { getDb } from "@/src/lib/db";
import { isMissingTable } from "@/src/lib/db/missing-table";
import { employerIntegrations, jobApplicationSettings, jobs } from "@/src/lib/db/schema";

export type EmployerResult = { ok?: string; error?: string; secret?: string } | null;

const NOT_READY = "This isn't switched on yet. Contact Xedruo support.";

const rule = z.enum(["off", "optional", "required"]);
const settingsSchema = z.object({
  jobId: z.uuid(),
  resume: rule,
  coverLetter: rule,
  documents: z.array(z.object({ id: z.string().max(100), label: z.string().trim().min(2).max(100), required: z.boolean() })).max(8),
  postingId: z.string().trim().max(300),
});

export async function saveApplicationSettings(input: unknown): Promise<EmployerResult> {
  const { company, membership, account } = await requireRecruiter();
  if (!["owner", "admin", "hr_manager"].includes(membership.role)) return { error: "Your role can't change this." };
  const parsed = settingsSchema.safeParse(input);
  if (!parsed.success) return { error: "Give every document a name of 2 to 100 characters." };
  const { jobId, resume, coverLetter, documents } = parsed.data;
  const names = documents.map(({ label }) => label.toLowerCase());
  if (new Set(names).size !== names.length) return { error: "Two documents have the same name." };

  const db = getDb();
  try {
    const [[job], [connection]] = await Promise.all([
      db.select({ id: jobs.id }).from(jobs).where(and(eq(jobs.id, jobId), isOwnJob(company.id))).limit(1),
      db.select({ provider: employerIntegrations.provider }).from(employerIntegrations).where(eq(employerIntegrations.companyId, company.id)).limit(1),
    ]);
    if (!job) return { error: "This job no longer exists." };
    // People often paste the whole address of the job instead of its number.
    const postingId = parseAtsUrl(parsed.data.postingId)?.postingId ?? parsed.data.postingId;
    if (postingId && connection && connection.provider !== "webhook" && !isPostingId(connection.provider, postingId)) {
      return { error: connection.provider === "greenhouse" ? "A Greenhouse job number has only digits. You can also paste the job's Greenhouse address." : "Paste the job's Lever address, such as https://jobs.lever.co/company/…" };
    }
    const values = {
      resumeRule: resume, coverLetterRule: coverLetter, externalPostingId: postingId || null, updatedBy: account.id, updatedAt: new Date(),
      documents: documents.map(({ id, label, required }) => ({ id: z.uuid().safeParse(id).success ? id : randomUUID(), label, required })),
    };
    await db.insert(jobApplicationSettings).values({ jobId, ...values }).onConflictDoUpdate({ target: jobApplicationSettings.jobId, set: values });
  } catch (error) {
    if (isMissingTable(error)) return { error: NOT_READY };
    console.error("Application settings could not be saved:", error);
    return { error: "We couldn't save this. Try again." };
  }
  refresh();
  return { ok: "Saved" };
}

/** Connects the company's recruitment system, or replaces the one it had. */
export async function connectSystem(_: EmployerResult, form: FormData): Promise<EmployerResult> {
  const { company, membership, account } = await requireRecruiter();
  if (!["owner", "admin"].includes(membership.role)) return { error: "Only an owner or admin of the company can change this." };
  if (["suspended", "rejected"].includes(company.verificationStatus)) return { error: "Your company can't connect a system right now. Contact Xedruo support." };
  const read = (name: string) => { const value = form.get(name); return typeof value === "string" ? value.trim() : ""; };
  const provider = read("provider");
  let target: { board: string | null; region: "global" | "eu"; endpointUrl: string | null };
  let secret: string;
  if (provider === "webhook") {
    const endpointUrl = read("endpointUrl");
    const problem = getWebhookProblem(endpointUrl);
    if (problem) return { error: problem };
    target = { board: null, region: "global", endpointUrl };
    secret = `hireuo_${randomBytes(32).toString("base64url")}`;
  } else if (provider === "greenhouse" || provider === "lever") {
    const board = read("board");
    secret = read("apiKey");
    if (!isBoardName(board)) return { error: provider === "greenhouse" ? "Enter your board name as it is in your Greenhouse address, such as acme in boards.greenhouse.io/acme." : "Enter your site name as it is in your Lever address, such as acme in jobs.lever.co/acme." };
    if (secret.length < 8 || secret.length > 500 || /\s/.test(secret)) return { error: "Check the API key. It looks incomplete." };
    target = { board, region: provider === "lever" && form.get("region") === "eu" ? "eu" : "global", endpointUrl: null };
    if (!(await boardExists(provider, target.region, board))) return { error: `We couldn't find ${board} on ${provider === "greenhouse" ? "Greenhouse" : "Lever"}. Check the spelling and that the page is public.` };
  } else return { error: "Choose a system." };

  const values = {
    provider: provider as "greenhouse" | "lever" | "webhook", ...target, secretEncrypted: encryptToken(secret),
    // Staff check every new or changed board again before imported jobs can use it.
    importedJobs: provider !== "webhook" && form.get("importedJobs") === "on" ? ("requested" as const) : ("not_requested" as const),
    reviewedBy: null, reviewedAt: null, lastError: null, lastDeliveredAt: null, createdBy: account.id, updatedAt: new Date(),
  };
  try {
    await getDb().insert(employerIntegrations).values({ companyId: company.id, ...values }).onConflictDoUpdate({ target: employerIntegrations.companyId, set: values });
    await writeAudit({ actorAccountId: account.id, action: "integration.connected", entityType: "company", entityId: company.id, details: { provider, board: target.board } });
  } catch (error) {
    if (isMissingTable(error)) return { error: NOT_READY };
    console.error("Recruitment system could not be connected:", error instanceof Error ? error.name : "unknown error");
    return { error: "We couldn't save this. Try again." };
  }
  refresh();
  return { ok: "Connected", ...(provider === "webhook" ? { secret } : {}) };
}

/** Both systems show their public boards without a key. The key itself can only be tested by a real application. */
async function boardExists(provider: "greenhouse" | "lever", region: string, board: string) {
  const url = provider === "greenhouse"
    ? `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(board)}`
    : `https://api.${region === "eu" ? "eu." : ""}lever.co/v0/postings/${encodeURIComponent(board)}?mode=json&limit=1`;
  try {
    const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(10_000) });
    return response.status !== 404;
  } catch {
    return true;
  }
}

export async function disconnectSystem(): Promise<EmployerResult> {
  const { company, membership, account } = await requireRecruiter();
  if (!["owner", "admin"].includes(membership.role)) return { error: "Only an owner or admin of the company can change this." };
  await getDb().delete(employerIntegrations).where(eq(employerIntegrations.companyId, company.id));
  await writeAudit({ actorAccountId: account.id, action: "integration.removed", entityType: "company", entityId: company.id });
  refresh();
  return { ok: "Disconnected" };
}
