import "server-only";

import { and, count, eq, gte, isNotNull, isNull, lte, sql, type SQL } from "drizzle-orm";

import { getDb } from "@/src/lib/db";
import { companies, jobProviders, jobs } from "@/src/lib/db/schema";
import { likePattern } from "./format";
import { perDay } from "./queries";

/**
 * How jobs reach the site and leave it. A job is counted as new on the day it
 * went live here, not the day the employer first posted it somewhere else.
 * Days start and end at midnight in Lagos, like everywhere else in the admin.
 */

const TIME_ZONE = sql.raw("'Africa/Lagos'");
const today = sql`(now() AT TIME ZONE ${TIME_ZONE})::date`;
const addedOn = sql`(${jobs.publishedAt} AT TIME ZONE ${TIME_ZONE})::date`;
const expiredOn = sql`(${jobs.expiresAt} AT TIME ZONE ${TIME_ZONE})::date`;

/**
 * A job that ran to its closing date. One that was closed or taken down before
 * that is not expired. A job past its date is already hidden from the site, even
 * while its status still says published.
 */
const hasExpired = sql`(${jobs.expiresAt} <= now() AND (${jobs.status} = 'published' OR (${jobs.status} = 'closed' AND ${jobs.updatedAt} >= ${jobs.expiresAt})))`;
const isLive = sql`(${jobs.status} = 'published' AND (${jobs.expiresAt} IS NULL OR ${jobs.expiresAt} > now()))`;

const countWhere = (condition: SQL) => sql<number>`(count(*) FILTER (WHERE ${condition}))::int`;

const measures = {
  today: countWhere(sql`${addedOn} = ${today}`),
  week: countWhere(sql`${addedOn} > ${today} - 7`),
  month: countWhere(sql`${addedOn} > ${today} - 30`),
  all: countWhere(sql`${jobs.publishedAt} IS NOT NULL`),
  live: countWhere(isLive),
  expired: countWhere(hasExpired),
};

export const EMPLOYERS = "employers";

export async function getJobTotals() {
  const [row] = await getDb()
    .select({
      ...measures,
      yesterday: countWhere(sql`${addedOn} = ${today} - 1`),
      expiredToday: countWhere(sql`${hasExpired} AND ${expiredOn} = ${today}`),
    })
    .from(jobs);
  return row;
}

/** Each job API, and the employers who post here themselves. */
export async function getJobSources() {
  const db = getDb();
  const [providers, counted] = await Promise.all([
    db.select({ id: jobProviders.id, slug: jobProviders.slug, name: jobProviders.name, isActive: jobProviders.isActive, lastSyncedAt: jobProviders.lastSyncedAt }).from(jobProviders).orderBy(jobProviders.name),
    db.select({ id: jobs.providerId, ...measures }).from(jobs).groupBy(jobs.providerId),
  ]);
  const byId = new Map(counted.map((row) => [row.id, row]));
  const none = { today: 0, week: 0, month: 0, all: 0, live: 0, expired: 0 };
  // An API that has added nothing stays in the list, because that is worth seeing.
  return [
    ...providers.map((provider) => ({ ...none, ...byId.get(provider.id), ...provider })),
    { ...none, ...byId.get(null), id: null, slug: EMPLOYERS, name: "Employers on this site", isActive: true, lastSyncedAt: null },
  ].sort((a, b) => b.today - a.today || b.all - a.all);
}

export async function getJobTrend() {
  const [added, expired] = await Promise.all([
    perDay(jobs, jobs.publishedAt),
    perDay(jobs, jobs.expiresAt, and(lte(jobs.expiresAt, new Date()), hasExpired)),
  ]);
  return { added, expired };
}

/** New jobs for each day and source, newest day first, with the quiet days left in. */
export async function getJobsByDay(days: number) {
  const db = getDb();
  const since = new Date(Date.now() - (days + 1) * 86_400_000);
  const dayOf = (column: SQL) => sql<string>`to_char(${column}, 'YYYY-MM-DD')`;
  const [added, expired] = await Promise.all([
    db.select({ day: dayOf(addedOn), providerId: jobs.providerId, value: count() }).from(jobs).where(and(isNotNull(jobs.publishedAt), gte(jobs.publishedAt, since))).groupBy(sql`1`, jobs.providerId),
    db.select({ day: dayOf(expiredOn), value: count() }).from(jobs).where(and(gte(jobs.expiresAt, since), hasExpired)).groupBy(sql`1`),
  ]);
  const key = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" });
  return Array.from({ length: days }, (_, index) => {
    const date = new Date(Date.now() - index * 86_400_000);
    const day = key.format(date);
    const bySource = new Map(added.filter((row) => row.day === day).map((row) => [row.providerId, row.value]));
    return {
      day,
      date,
      bySource,
      total: [...bySource.values()].reduce((sum, value) => sum + value, 0),
      expired: expired.find((row) => row.day === day)?.value ?? 0,
    };
  });
}

export const periods = ["today", "week", "month", "all"] as const;
export type Period = (typeof periods)[number];

/**
 * Jobs for each company. Imported jobs all belong to one system company, so the
 * employer's name on the job is used first. Spelling in capitals makes no difference.
 */
export async function getCompanyJobs(options: { period: Period; source?: string; q?: string; limit: number; offset?: number }) {
  const db = getDb();
  const name = sql<string | null>`COALESCE(NULLIF(btrim(${jobs.companyName}), ''), CASE WHEN ${jobs.providerId} IS NULL THEN ${companies.name} END)`;
  const inPeriod = measures[options.period];
  const grouped = db
    .select({
      name: sql<string | null>`min(${name})`.as("company_label"),
      added: sql<number>`${inPeriod}`.as("added"),
      all: sql<number>`${measures.all}`.as("all_time"),
      live: sql<number>`${measures.live}`.as("live"),
      expired: sql<number>`${measures.expired}`.as("expired"),
      sources: sql<string>`string_agg(DISTINCT COALESCE(${jobProviders.name}, 'Employer'), ', ')`.as("sources"),
    })
    .from(jobs)
    .leftJoin(companies, eq(jobs.companyId, companies.id))
    .leftJoin(jobProviders, eq(jobs.providerId, jobProviders.id))
    .where(and(
      isNotNull(jobs.publishedAt),
      options.q ? sql`${name} ILIKE ${likePattern(options.q)}` : undefined,
      options.source === EMPLOYERS ? isNull(jobs.providerId) : options.source ? eq(jobProviders.slug, options.source) : undefined,
    ))
    .groupBy(sql`lower(${name})`)
    .having(sql`${inPeriod} > 0`)
    .as("grouped");
  const [rows, [totals]] = await Promise.all([
    db.select().from(grouped).orderBy(sql`${grouped.added} DESC`, sql`${grouped.all} DESC`, grouped.name).limit(options.limit).offset(options.offset ?? 0),
    db.select({ value: count() }).from(grouped),
  ]);
  return { rows, total: totals?.value ?? 0 };
}
