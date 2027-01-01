import "server-only";

import { cache } from "react";
import { and, eq, exists, ilike, inArray, isNotNull, isNull, or, sql, type SQL } from "drizzle-orm";

import { getDb } from "@/src/lib/db";
import { isMissingTable } from "@/src/lib/db/missing-table";
import {
  companyMemberships, employerIntegrations, jobApplicationSettings, jobs, submittedJobs,
  type DeliveryChannel, type DeliveryTarget, type IntegrationProvider,
} from "@/src/lib/db/schema";
import { isEmailReady } from "@/src/lib/email/send";
import { getBoardUrlPrefixes, parseAtsUrl } from "./ats-url";

/**
 * How an application for a job reaches the employer.
 *
 * Every open job goes through here, and a form is only offered when there is a real
 * way to deliver it. An applicant is never asked for a CV that nobody would receive.
 */
export type ApplyRoute =
  | {
      kind: "hireuo";
      /** Whether the employer also reads it in their Hireuo workspace. */
      inWorkspace: boolean;
      delivery: { channel: DeliveryChannel; integrationId: string | null; target: DeliveryTarget } | null;
    }
  | { kind: "external"; url: string | null };

export type RouteJob = {
  id: string;
  companyId: string;
  providerId: string | null;
  applicationUrl: string | null;
  originalJobUrl: string | null;
};

const READER_ROLES = ["owner", "admin", "hr_manager", "recruiter"] as const;

type Connection = { id: string; companyId: string; provider: IntegrationProvider; board: string | null; region: "global" | "eu" };
const connectionFields = {
  id: employerIntegrations.id, companyId: employerIntegrations.companyId, provider: employerIntegrations.provider,
  board: employerIntegrations.board, region: employerIntegrations.region,
};

/** Employers whose board staff have checked. Null until migration 0017 has been run. */
const getApprovedBoards = cache(async (): Promise<Connection[] | null> => {
  try {
    return await getDb().select(connectionFields).from(employerIntegrations).where(eq(employerIntegrations.importedJobs, "approved"));
  } catch (error) {
    if (isMissingTable(error)) return null;
    throw error;
  }
});

/** False until migration 0017 has been run. Nothing can be sent before that. */
export async function isApplyingReady() {
  return (await getApprovedBoards()) !== null;
}

export function pickRoute(
  job: RouteJob,
  facts: {
    hasReader: boolean;
    /** The company's own connection. */
    connection: Connection | null;
    approvedBoards: Connection[];
    applicationEmail: string | null;
    externalPostingId: string | null;
    emailReady: boolean;
  },
): ApplyRoute {
  const url = job.applicationUrl ?? job.originalJobUrl;
  const posting = parseAtsUrl(job.applicationUrl) ?? parseAtsUrl(job.originalJobUrl);
  const byEmail = facts.applicationEmail && facts.emailReady
    ? { channel: "email" as const, integrationId: null, target: { email: facts.applicationEmail } }
    : null;

  if (job.providerId) {
    // An imported job belongs to the employer named on it, so only their checked board or a staff-set email will do.
    const owner = posting && facts.approvedBoards.find((item) =>
      item.provider === posting.provider && item.region === posting.region && item.board?.toLowerCase() === posting.board);
    if (owner) {
      return {
        kind: "hireuo", inWorkspace: false,
        delivery: { channel: owner.provider, integrationId: owner.id, target: { board: owner.board!, region: owner.region, postingId: posting.postingId } },
      };
    }
    return byEmail ? { kind: "hireuo", inWorkspace: false, delivery: byEmail } : { kind: "external", url };
  }

  if (!facts.hasReader) return byEmail ? { kind: "hireuo", inWorkspace: false, delivery: byEmail } : { kind: "external", url };

  const { connection } = facts;
  let delivery: Extract<ApplyRoute, { kind: "hireuo" }>["delivery"] = null;
  if (connection?.provider === "webhook") delivery = { channel: "webhook", integrationId: connection.id, target: {} };
  else if (connection?.board) {
    const isSameBoard = posting?.provider === connection.provider && posting.region === connection.region && posting.board === connection.board.toLowerCase();
    const postingId = facts.externalPostingId ?? (isSameBoard ? posting.postingId : null);
    if (postingId) delivery = { channel: connection.provider, integrationId: connection.id, target: { board: connection.board, region: connection.region, postingId } };
  }
  return { kind: "hireuo", inWorkspace: true, delivery: delivery ?? byEmail };
}

export async function getApplyRoute(job: RouteJob): Promise<ApplyRoute> {
  const db = getDb();
  const approvedBoards = await getApprovedBoards();
  if (approvedBoards === null) return { kind: "external", url: job.applicationUrl ?? job.originalJobUrl };
  const [[reader], [connection], [settings], [submission]] = await Promise.all([
    db.select({ id: companyMemberships.id }).from(companyMemberships)
      .where(and(eq(companyMemberships.companyId, job.companyId), eq(companyMemberships.status, "active"), inArray(companyMemberships.role, [...READER_ROLES]))).limit(1),
    db.select(connectionFields).from(employerIntegrations).where(eq(employerIntegrations.companyId, job.companyId)).limit(1),
    db.select({ email: jobApplicationSettings.applicationEmail, postingId: jobApplicationSettings.externalPostingId }).from(jobApplicationSettings).where(eq(jobApplicationSettings.jobId, job.id)).limit(1),
    db.select({ email: submittedJobs.applicationEmail }).from(submittedJobs).where(and(eq(submittedJobs.publishedJobId, job.id), isNotNull(submittedJobs.applicationEmail))).limit(1),
  ]);
  return pickRoute(job, {
    hasReader: Boolean(reader),
    connection: connection ?? null,
    approvedBoards,
    applicationEmail: settings?.email ?? (job.providerId ? null : submission?.email?.trim() || null),
    externalPostingId: settings?.postingId ?? null,
    emailReady: isEmailReady(),
  });
}

/** The same rules for lists of jobs, as one condition the database can filter and show a label by. */
export const getOnHireuoCondition = cache(async (): Promise<SQL<boolean>> => {
  const boards = await getApprovedBoards();
  if (boards === null) return sql<boolean>`false`;
  const db = getDb();
  const isOwn = isNull(jobs.providerId);
  const ways: (SQL | undefined)[] = [
    and(isOwn, exists(db.select({ one: sql`1` }).from(companyMemberships)
      .where(and(eq(companyMemberships.companyId, jobs.companyId), eq(companyMemberships.status, "active"), inArray(companyMemberships.role, [...READER_ROLES]))))),
  ];
  if (isEmailReady()) {
    ways.push(
      exists(db.select({ one: sql`1` }).from(jobApplicationSettings).where(and(eq(jobApplicationSettings.jobId, jobs.id), isNotNull(jobApplicationSettings.applicationEmail)))),
      and(isOwn, exists(db.select({ one: sql`1` }).from(submittedJobs).where(and(eq(submittedJobs.publishedJobId, jobs.id), sql`btrim(${submittedJobs.applicationEmail}) <> ''`)))),
    );
  }
  for (const { provider, region, board } of boards) {
    if (provider === "webhook" || !board) continue;
    for (const prefix of getBoardUrlPrefixes({ provider, region, board })) {
      ways.push(ilike(jobs.applicationUrl, `${prefix.replace(/[\\%_]/g, "\\$&")}%`));
    }
  }
  return sql<boolean>`(${or(...ways)})`;
});
