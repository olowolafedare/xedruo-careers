import "server-only";

import { and, desc, eq, gt, inArray, isNull, lte, notExists, notInArray, or, sql } from "drizzle-orm";

import { getDb } from "../db";
import { orIfMissing } from "../db/missing-table";
import {
  adminHolds,
  badgeApplications,
  badges,
  companies,
  companyMemberships,
  jobs,
  notifications,
  type BadgePlan,
} from "../db/schema";

/** A badge belongs to one person or one company. */
export type BadgeSubject = { accountId: string; companyId?: undefined } | { companyId: string; accountId?: undefined };

export const activeBadge = () =>
  and(isNull(badges.endedAt), or(isNull(badges.expiresAt), gt(badges.expiresAt, new Date())));

export function badgeBelongsTo(subject: BadgeSubject) {
  return subject.companyId !== undefined
    ? eq(badges.companyId, subject.companyId)
    : eq(badges.accountId, subject.accountId);
}

export function applicationBelongsTo(subject: BadgeSubject) {
  return subject.companyId !== undefined
    ? eq(badgeApplications.companyId, subject.companyId)
    : eq(badgeApplications.accountId, subject.accountId);
}

const clean = (ids: (string | null | undefined)[]) => [...new Set(ids.filter((id): id is string => Boolean(id)))];

/** Which of these companies show the blue tick. A suspended company never does. */
export async function getVerifiedCompanyIds(ids: (string | null | undefined)[]) {
  const wanted = clean(ids);
  if (!wanted.length) return new Set<string>();
  const rows = await orIfMissing(
    getDb()
      .select({ id: companies.id })
      .from(badges)
      .innerJoin(companies, eq(badges.companyId, companies.id))
      .where(and(inArray(companies.id, wanted), notInArray(companies.verificationStatus, ["suspended", "rejected"]), activeBadge())),
    [],
  );
  return new Set(rows.map(({ id }) => id));
}

/** Which of these people show the blue tick. A suspended account never does. */
export async function getVerifiedAccountIds(ids: (string | null | undefined)[]) {
  const wanted = clean(ids);
  if (!wanted.length) return new Set<string>();
  const db = getDb();
  const rows = await orIfMissing(
    db
      .select({ id: badges.accountId })
      .from(badges)
      .where(
        and(
          inArray(badges.accountId, wanted),
          activeBadge(),
          notExists(
            db
              .select({ id: adminHolds.id })
              .from(adminHolds)
              .where(and(eq(adminHolds.entityType, "account"), eq(adminHolds.entityId, badges.accountId), isNull(adminHolds.liftedAt))),
          ),
        ),
      ),
    [],
  );
  return new Set(rows.map(({ id }) => id!));
}

/**
 * The company to show a tick for on a job. Imported jobs sit under a shared company
 * but show the employer's own name, so a tick there would vouch for the wrong one.
 */
export const jobBadgeCompanyId = sql<string | null>`CASE WHEN ${jobs.providerId} IS NULL AND (${jobs.companyName} IS NULL OR ${jobs.companyName} = ${companies.name}) THEN ${companies.id} END`;

export async function getCurrentBadge(subject: BadgeSubject) {
  const [badge] = await getDb().select().from(badges).where(and(badgeBelongsTo(subject), activeBadge())).limit(1);
  return badge ?? null;
}

/** Closes a badge that ran out, then adds the new one. Both happen together. */
export async function giveBadge(
  subject: BadgeSubject,
  input: { route: "invited" | "paid" | "granted"; plan: BadgePlan | null; expiresAt: Date | null; applicationId?: string; grantedBy: string },
) {
  const db = getDb();
  const now = new Date();
  await db.batch([
    db
      .update(badges)
      .set({ endedAt: now, endedReason: "Ran out" })
      .where(and(badgeBelongsTo(subject), isNull(badges.endedAt), lte(badges.expiresAt, now))),
    db.insert(badges).values({
      accountId: subject.accountId ?? null,
      companyId: subject.companyId ?? null,
      startsAt: now,
      ...input,
    }),
  ]);
}

export async function getLatestApplication(subject: BadgeSubject) {
  const [application] = await getDb()
    .select()
    .from(badgeApplications)
    .where(applicationBelongsTo(subject))
    .orderBy(desc(badgeApplications.createdAt))
    .limit(1);
  return application ?? null;
}

/** Tells the person, or everyone who runs the company. */
export async function notifyBadgeSubject(subject: BadgeSubject, notice: { title: string; message: string }) {
  const db = getDb();
  const accountIds =
    subject.companyId !== undefined
      ? (
          await db
            .select({ id: companyMemberships.accountId })
            .from(companyMemberships)
            .where(
              and(
                eq(companyMemberships.companyId, subject.companyId),
                eq(companyMemberships.status, "active"),
                inArray(companyMemberships.role, ["owner", "admin"]),
              ),
            )
        ).map(({ id }) => id)
      : [subject.accountId];
  if (!accountIds.length) return;
  await db.insert(notifications).values(
    accountIds.map((accountId) => ({
      accountId,
      type: "verification_badge",
      ...notice,
      actionUrl: subject.companyId !== undefined ? "/recruiter/verification" : "/candidate/verification",
    })),
  );
}
