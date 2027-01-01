import "server-only";

import { and, count, desc, eq, exists, gte, inArray, isNull, or, sql, type SQL } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";

import { getDb } from "@/src/lib/db";
import { orIfMissing } from "@/src/lib/db/missing-table";
import {
  accounts,
  adminHolds,
  applicationDeliveries,
  applications,
  auditLogs,
  badgeApplications,
  badgePayments,
  candidateProfiles,
  companies,
  employerIntegrations,
  jobs,
  recruiterProfiles,
  submittedJobs,
} from "@/src/lib/db/schema";
import type { QueueCounts } from "./components/shell";

/** A person's name can be on their job-seeker or their recruiter profile. */
export const personName = sql<string | null>`COALESCE(NULLIF(${candidateProfiles.fullName}, ''), NULLIF(${recruiterProfiles.fullName}, ''))`;

export const isSuspended = () =>
  exists(
    getDb()
      .select({ id: adminHolds.id })
      .from(adminHolds)
      .where(and(eq(adminHolds.entityType, "account"), eq(adminHolds.entityId, accounts.id), isNull(adminHolds.liftedAt))),
  );

export const waitingCompanyStatuses = ["pending", "under_review"] as const;
export const waitingSubmissionStatuses = ["pending", "under_review", "approved"] as const;

async function total(table: PgTable, where?: SQL) {
  const [row] = await getDb().select({ value: count() }).from(table).where(where);
  return row?.value ?? 0;
}

export async function getQueueCounts(): Promise<QueueCounts> {
  const [badges, waitingCompanies, waitingJobs, submissions, undelivered, boards] = await Promise.all([
    orIfMissing(total(badgeApplications, eq(badgeApplications.status, "submitted")), 0),
    total(companies, inArray(companies.verificationStatus, [...waitingCompanyStatuses])),
    total(jobs, eq(jobs.status, "pending_review")),
    orIfMissing(total(submittedJobs, inArray(submittedJobs.status, [...waitingSubmissionStatuses])), 0),
    // Applications the employer can't see anywhere, and boards waiting for a check.
    orIfMissing(total(applicationDeliveries, and(eq(applicationDeliveries.status, "failed"), sql`${applicationDeliveries.target}->>'only' = 'true'`)), 0),
    orIfMissing(total(employerIntegrations, eq(employerIntegrations.importedJobs, "requested")), 0),
  ]);
  return { badges, companies: waitingCompanies, jobs: waitingJobs, submissions, delivery: undelivered + boards };
}

const DAYS = 30;

/** Rows added per day, with a zero for the quiet days. */
export async function perDay(table: PgTable, column: PgColumn, where?: SQL) {
  const day = sql<string>`to_char(${column} AT TIME ZONE 'Africa/Lagos', 'YYYY-MM-DD')`;
  const since = new Date(Date.now() - DAYS * 86_400_000);
  const rows = await getDb().select({ day, value: count() }).from(table).where(and(gte(column, since), where)).groupBy(sql`1`);
  const values = new Map(rows.map((row) => [row.day, row.value]));
  const key = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" });
  const label = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", day: "numeric", month: "short" });
  return Array.from({ length: DAYS }, (_, index) => {
    const date = new Date(Date.now() - (DAYS - 1 - index) * 86_400_000);
    return { label: label.format(date), value: values.get(key.format(date)) ?? 0 };
  });
}

export async function getOverview() {
  const db = getDb();
  const liveJobs = and(eq(jobs.status, "published"), or(isNull(jobs.expiresAt), gte(jobs.expiresAt, new Date())));
  const [people, companyTotal, live, ownLive, applicationTotal, signups, applied, stages, nextBadges, nextCompanies, nextJobs, refunds] = await Promise.all([
    total(accounts),
    total(companies),
    total(jobs, liveJobs),
    total(jobs, and(liveJobs, isNull(jobs.providerId))),
    total(applications),
    perDay(accounts, accounts.createdAt),
    perDay(applications, applications.submittedAt),
    db.select({ status: applications.status, value: count() }).from(applications).groupBy(applications.status),
    db
      .select({ id: badgeApplications.id, name: sql<string | null>`COALESCE(${companies.name}, ${candidateProfiles.fullName}, ${recruiterProfiles.fullName}, ${accounts.email})`, isCompany: sql<boolean>`${badgeApplications.companyId} IS NOT NULL`, dueAt: badgeApplications.reviewDueAt })
      .from(badgeApplications)
      .leftJoin(companies, eq(badgeApplications.companyId, companies.id))
      .leftJoin(accounts, eq(badgeApplications.accountId, accounts.id))
      .leftJoin(candidateProfiles, eq(candidateProfiles.accountId, accounts.id))
      .leftJoin(recruiterProfiles, eq(recruiterProfiles.accountId, accounts.id))
      .where(eq(badgeApplications.status, "submitted"))
      .orderBy(badgeApplications.reviewDueAt)
      .limit(4),
    db.select({ id: companies.id, name: companies.name, createdAt: companies.createdAt }).from(companies).where(inArray(companies.verificationStatus, [...waitingCompanyStatuses])).orderBy(companies.createdAt).limit(4),
    db.select({ id: jobs.id, title: jobs.title, updatedAt: jobs.updatedAt }).from(jobs).where(eq(jobs.status, "pending_review")).orderBy(jobs.updatedAt).limit(4),
    total(badgePayments, eq(badgePayments.status, "refund_due")),
  ]);
  return { people, companyTotal, live, ownLive, applicationTotal, signups, applied, stages, nextBadges, nextCompanies, nextJobs, refunds };
}

export async function getActivity(options: { limit: number; offset?: number; where?: SQL }) {
  return getDb()
    .select({
      id: auditLogs.id,
      action: auditLogs.action,
      entityType: auditLogs.entityType,
      entityId: auditLogs.entityId,
      details: auditLogs.details,
      ipAddress: auditLogs.ipAddress,
      createdAt: auditLogs.createdAt,
      actor: sql<string | null>`COALESCE(NULLIF(${candidateProfiles.fullName}, ''), NULLIF(${recruiterProfiles.fullName}, ''), ${accounts.email})`,
    })
    .from(auditLogs)
    .leftJoin(accounts, eq(auditLogs.actorAccountId, accounts.id))
    .leftJoin(candidateProfiles, eq(candidateProfiles.accountId, accounts.id))
    .leftJoin(recruiterProfiles, eq(recruiterProfiles.accountId, accounts.id))
    .where(options.where)
    .orderBy(desc(auditLogs.createdAt))
    .limit(options.limit)
    .offset(options.offset ?? 0);
}

/**
 * The strongest performers without a badge, to choose who to invite.
 * People are ranked by how far employers took them, companies by hiring activity.
 */
export async function getInviteSuggestions() {
  const db = getDb();
  const noBadge = (column: SQL) =>
    sql`NOT EXISTS (SELECT 1 FROM hireuo_badges b WHERE ${column} AND b.ended_at IS NULL AND (b.expires_at IS NULL OR b.expires_at > now()))`;
  const noRequest = (column: SQL) =>
    sql`NOT EXISTS (SELECT 1 FROM hireuo_badge_applications r WHERE ${column} AND r.status IN ('invited', 'awaiting_payment', 'submitted', 'information_requested'))`;
  const applied = sql<number>`count(DISTINCT ${applications.id})::int`;
  const interviews = sql<number>`(count(DISTINCT ${applications.id}) FILTER (WHERE ${applications.status} IN ('shortlisted', 'assessment', 'interview')))::int`;
  const hires = sql<number>`(count(DISTINCT ${applications.id}) FILTER (WHERE ${applications.status} IN ('offered', 'hired')))::int`;
  const posted = sql<number>`count(DISTINCT ${jobs.id})::int`;
  const answered = sql<number>`(count(DISTINCT ${applications.id}) FILTER (WHERE ${applications.status} NOT IN ('submitted', 'withdrawn')))::int`;

  const [people, employers] = await Promise.all([
    db
      .select({ id: accounts.id, name: personName, email: accounts.email, applied, interviews, hires })
      .from(accounts)
      .innerJoin(applications, eq(applications.candidateAccountId, accounts.id))
      .leftJoin(candidateProfiles, eq(candidateProfiles.accountId, accounts.id))
      .leftJoin(recruiterProfiles, eq(recruiterProfiles.accountId, accounts.id))
      .where(and(noBadge(sql`b.account_id = ${accounts.id}`), noRequest(sql`r.account_id = ${accounts.id}`), sql`NOT ${isSuspended()}`))
      .groupBy(accounts.id, candidateProfiles.fullName, recruiterProfiles.fullName)
      .orderBy(desc(hires), desc(interviews), desc(applied))
      .limit(15),
    db
      .select({ id: companies.id, name: companies.name, status: companies.verificationStatus, posted, applied, answered, hires })
      .from(companies)
      .innerJoin(jobs, and(eq(jobs.companyId, companies.id), isNull(jobs.providerId)))
      .leftJoin(applications, eq(applications.jobId, jobs.id))
      .where(and(eq(companies.verificationStatus, "approved"), noBadge(sql`b.company_id = ${companies.id}`), noRequest(sql`r.company_id = ${companies.id}`)))
      .groupBy(companies.id)
      .orderBy(desc(hires), desc(answered), desc(posted))
      .limit(15),
  ]);
  return { people, employers };
}

// Written out in full, because a column inside a subquery loses its table name here.
export const memberCount = sql<number>`(SELECT count(*)::int FROM hireuo_company_memberships m WHERE m.company_id = hireuo_companies.id AND m.status = 'active')`;
export const jobCount = sql<number>`(SELECT count(*)::int FROM hireuo_jobs j WHERE j.company_id = hireuo_companies.id)`;
