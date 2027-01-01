import "server-only";

import { and, asc, eq, gt, lt, lte, or, sql } from "drizzle-orm";

import { decryptToken } from "@/src/lib/auth/token-crypto";
import { getDb } from "@/src/lib/db";
import {
  accounts, applicationDeliveries, applicationDocuments, applications, applicationSubmissions, candidateDocuments, employerIntegrations, jobs, notifications,
  type DeliveryStatus,
} from "@/src/lib/db/schema";
import { EmailError, isEmailReady, sendEmail } from "@/src/lib/email/send";
import { SITE_URL } from "@/src/lib/seo/job-pages";
import { createPrivateFileUrl, downloadPrivateFile } from "@/src/lib/storage/r2";
import { sendToEmployerEmail } from "./channels/employer-email";
import { sendToGreenhouse } from "./channels/greenhouse";
import { sendToLever } from "./channels/lever";
import { DeliveryError, type Packet } from "./channels/types";
import { sendToWebhook } from "./channels/webhook";

const MINUTE_MS = 60_000;
/** Waits between tries: about three days in all before staff are asked to look. */
const WAITS_MINUTES = [10, 60, 180, 360, 720, 1440, 1440];
/** A try that has not finished after this long was cut off. */
const STUCK_MS = 10 * MINUTE_MS;
/** A run on Cloudflare's free plan may make 50 requests, and each delivery takes up to about 10. */
const PER_RUN = 4;
const LINK_SECONDS = 24 * 60 * 60;

export function getNextAttempt(attempts: number, now: Date) {
  const wait = WAITS_MINUTES[attempts - 1];
  return wait === undefined ? null : new Date(now.getTime() + wait * MINUTE_MS);
}

async function loadPacket(applicationId: string) {
  const db = getDb();
  const [[row], files] = await Promise.all([
    db.select({ submission: applicationSubmissions, delivery: applicationDeliveries, coverLetter: applications.coverLetter, submittedAt: applications.submittedAt, accountId: applications.candidateAccountId, jobId: jobs.id, jobTitle: jobs.title, jobSlug: jobs.slug, integration: employerIntegrations })
      .from(applicationDeliveries)
      .innerJoin(applications, eq(applicationDeliveries.applicationId, applications.id))
      .innerJoin(applicationSubmissions, eq(applicationSubmissions.applicationId, applications.id))
      .innerJoin(jobs, eq(applications.jobId, jobs.id))
      .leftJoin(employerIntegrations, eq(applicationDeliveries.integrationId, employerIntegrations.id))
      .where(eq(applicationDeliveries.applicationId, applicationId)).limit(1),
    db.select({ purpose: applicationDocuments.purpose, label: applicationDocuments.label, questionKey: applicationDocuments.questionKey, name: candidateDocuments.originalName, mimeType: candidateDocuments.mimeType, objectKey: candidateDocuments.objectKey })
      .from(applicationDocuments).innerJoin(candidateDocuments, eq(applicationDocuments.documentId, candidateDocuments.id))
      .where(eq(applicationDocuments.applicationId, applicationId)).orderBy(asc(applicationDocuments.createdAt)),
  ]);
  if (!row) return null;
  const { submission } = row;
  const packet: Packet = {
    applicationId,
    reference: submission.reference,
    submittedAt: row.submittedAt,
    job: { id: row.jobId, title: row.jobTitle, employer: submission.employerName, url: `${SITE_URL}/jobs/${row.jobSlug}` },
    applicant: { fullName: submission.fullName, email: submission.email, phone: submission.phone, location: submission.location, linkedinUrl: submission.linkedinUrl, portfolioUrl: submission.portfolioUrl },
    coverLetter: row.coverLetter,
    answers: submission.answers,
    consents: submission.consents,
    files: files.map(({ objectKey, ...file }) => ({
      ...file,
      read: () => downloadPrivateFile(objectKey),
      link: () => createPrivateFileUrl(objectKey, { downloadName: file.name, expiresIn: LINK_SECONDS }),
    })),
    target: row.delivery.target,
  };
  return { packet, ...row };
}

async function send({ packet, delivery, integration }: NonNullable<Awaited<ReturnType<typeof loadPacket>>>) {
  if (delivery.channel === "email") return sendToEmployerEmail(packet);
  // Removing or changing the connection also stops applications that were still waiting.
  if (!integration || integration.provider !== delivery.channel) throw new DeliveryError("The employer's recruitment system is no longer connected.", false);
  const secret = decryptToken(integration.secretEncrypted);
  if (delivery.channel === "greenhouse") return sendToGreenhouse(packet, secret);
  if (delivery.channel === "lever") return sendToLever(packet, secret);
  return sendToWebhook(packet, integration.endpointUrl ?? "", secret);
}

/** Sends one application on to the employer. Safe to call twice: only one call gets to send it. */
export async function deliverApplication(applicationId: string, options: { force?: boolean } = {}): Promise<DeliveryStatus | null> {
  const db = getDb();
  const now = new Date();
  const [claimed] = await db.update(applicationDeliveries)
    .set({ status: "sending", attempts: sql`${applicationDeliveries.attempts} + 1`, lastAttemptAt: now, updatedAt: now })
    .where(and(
      eq(applicationDeliveries.applicationId, applicationId),
      or(
        options.force ? sql`${applicationDeliveries.status} IN ('pending', 'failed')` : eq(applicationDeliveries.status, "pending"),
        and(eq(applicationDeliveries.status, "sending"), lt(applicationDeliveries.lastAttemptAt, new Date(now.getTime() - STUCK_MS))),
      ),
    ))
    .returning({ attempts: applicationDeliveries.attempts });
  if (!claimed) {
    const [row] = await db.select({ status: applicationDeliveries.status }).from(applicationDeliveries).where(eq(applicationDeliveries.applicationId, applicationId)).limit(1);
    return row?.status ?? null;
  }

  const loaded = await loadPacket(applicationId);
  if (!loaded) return null;
  const { integration } = loaded;
  try {
    const externalId = await send(loaded);
    const at = new Date();
    await db.update(applicationDeliveries).set({ status: "delivered", deliveredAt: at, externalId, lastError: null, updatedAt: at }).where(eq(applicationDeliveries.applicationId, applicationId));
    if (integration) await db.update(employerIntegrations).set({ lastDeliveredAt: at, lastError: null }).where(eq(employerIntegrations.id, integration.id));
    return "delivered";
  } catch (error) {
    const known = error instanceof DeliveryError;
    if (!known) console.error("Application delivery failed:", applicationId, error instanceof Error ? error.name : "unknown error");
    const message = known ? error.message : "Something went wrong while sending.";
    const next = !known || error.mayRetry ? getNextAttempt(claimed.attempts, now) : null;
    const status = next ? "pending" : "failed";
    await db.update(applicationDeliveries).set({ status, lastError: message, updatedAt: new Date(), ...(next ? { nextAttemptAt: next } : {}) }).where(eq(applicationDeliveries.applicationId, applicationId));
    if (integration) await db.update(employerIntegrations).set({ lastError: message }).where(eq(employerIntegrations.id, integration.id));
    // An employer on Hireuo already has it in their workspace, so only the others need telling.
    if (status === "failed" && loaded.delivery.target.only) {
      await db.insert(notifications).values({
        accountId: loaded.accountId, type: "application_update", title: "Your application hasn't reached the employer",
        message: `We couldn't pass on your application for ${loaded.jobTitle}. Our team has been told and will try to fix it.`,
        entityType: "application", entityId: applicationId, actionUrl: `/candidate/applications/${applicationId}`,
      });
    }
    return status;
  }
}

/** The applicant's receipt. It goes to the address they sign in with, so the form can't be used to email strangers. */
export async function sendConfirmation(applicationId: string) {
  const db = getDb();
  const [row] = await db.select({
    reference: applicationSubmissions.reference, name: applicationSubmissions.fullName, employer: applicationSubmissions.employerName, state: applicationSubmissions.confirmationEmail,
    email: accounts.email, title: jobs.title, delivery: applicationDeliveries.status, target: applicationDeliveries.target,
    files: sql<string[]>`COALESCE((SELECT json_agg(d.label || ': ' || c.original_name ORDER BY array_position(ARRAY['resume', 'cover_letter', 'requested', 'answer'], d.purpose), d.label) FROM hireuo_application_documents d JOIN hireuo_candidate_documents c ON c.id = d.document_id WHERE d.application_id = ${applications.id}), '[]'::json)`,
  }).from(applications)
    .innerJoin(applicationSubmissions, eq(applicationSubmissions.applicationId, applications.id))
    .innerJoin(accounts, eq(applications.candidateAccountId, accounts.id))
    .innerJoin(jobs, eq(applications.jobId, jobs.id))
    .leftJoin(applicationDeliveries, eq(applicationDeliveries.applicationId, applications.id))
    .where(eq(applications.id, applicationId)).limit(1);
  if (!row || row.state !== "pending") return;

  let result: "sent" | "failed" | "off" | "pending" = "off";
  if (row.email && isEmailReady()) {
    const status = !row.target?.only
      ? `${row.employer} can read it in their Hireuo workspace.`
      : row.delivery === "delivered"
        ? `It has been sent to ${row.employer}.`
        : `We are sending it to ${row.employer}. You can check in My jobs that it arrived.`;
    try {
      await sendEmail({
        to: row.email,
        subject: `We have your application for ${row.title}`,
        text: [
          `Hi ${row.name.split(" ")[0]},`,
          `Your application for ${row.title} at ${row.employer} is in. ${status}`,
          `Reference: ${row.reference}`,
          row.files.length ? `Files you sent:\n${row.files.join("\n")}` : "You didn't add any files.",
          `See your application and its status:\n${SITE_URL}/candidate/applications/${applicationId}`,
          "Hireuo by Xedruo",
        ].join("\n\n"),
        idempotencyKey: `confirmation-${applicationId}`,
      });
      result = "sent";
    } catch (error) {
      // Left waiting when it may work later. The timer stops trying after a day.
      result = error instanceof EmailError && error.mayRetry ? "pending" : "failed";
    }
  }
  if (result !== "pending") await db.update(applicationSubmissions).set({ confirmationEmail: result }).where(eq(applicationSubmissions.applicationId, applicationId));
}

/** Everything that happens right after an application is saved, without keeping the applicant waiting. */
export async function finishApplication(applicationId: string) {
  await deliverApplication(applicationId).catch((error) => console.error("Application delivery stopped:", applicationId, error instanceof Error ? error.name : "unknown error"));
  await sendConfirmation(applicationId).catch((error) => console.error("Application confirmation stopped:", applicationId, error instanceof Error ? error.name : "unknown error"));
}

/** Run by the timer: tries waiting deliveries again and sends confirmations that were missed. */
export async function deliverWaiting(now = new Date()) {
  const db = getDb();
  const due = await db.select({ id: applicationDeliveries.applicationId }).from(applicationDeliveries)
    .where(or(
      and(eq(applicationDeliveries.status, "pending"), lte(applicationDeliveries.nextAttemptAt, now)),
      and(eq(applicationDeliveries.status, "sending"), lt(applicationDeliveries.lastAttemptAt, new Date(now.getTime() - STUCK_MS))),
    ))
    .orderBy(asc(applicationDeliveries.nextAttemptAt)).limit(PER_RUN);
  const results: Record<string, number> = { delivered: 0, pending: 0, failed: 0 };
  for (const { id } of due) {
    const status = await deliverApplication(id).catch(() => "pending" as const);
    if (status && status in results) results[status]++;
  }
  const unconfirmed = await db.select({ id: applicationSubmissions.applicationId }).from(applicationSubmissions)
    .where(and(eq(applicationSubmissions.confirmationEmail, "pending"), lt(applicationSubmissions.createdAt, new Date(now.getTime() - 5 * MINUTE_MS)), gt(applicationSubmissions.createdAt, new Date(now.getTime() - 24 * 60 * MINUTE_MS))))
    .orderBy(asc(applicationSubmissions.createdAt)).limit(PER_RUN);
  for (const { id } of unconfirmed) await sendConfirmation(id).catch(() => undefined);
  return { tried: due.length, ...results, confirmations: unconfirmed.length };
}
