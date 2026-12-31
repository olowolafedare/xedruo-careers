import "server-only";

import { randomUUID } from "node:crypto";
import { and, eq, inArray, isNotNull, ne, sql } from "drizzle-orm";

import { getDb } from "@/src/lib/db";
import { accounts, companies, countries, jobProviderMappings, jobProviders, jobs } from "@/src/lib/db/schema";
import { HeadcountError, listHeadcountJobIds, listHeadcountJobs } from "./client";
import { normalizeHeadcountJob, type HeadcountJob, type ImportedJob } from "./normalizer";

const PROVIDER = "headcountlabs";
const HOME_COUNTRY = "NG";

/**
 * Cloudflare's free plan stops a run after 50 requests, and each page of jobs
 * takes about 5 of them. So a run is small, and there is one every 2 hours.
 */
const RUN_EVERY_HOURS = 2;
const PAGE_SIZE = 100;
const HOME_PAGES = 3;
const COUNTRIES_PER_RUN = 2;
const JOBS_PER_COUNTRY = 40;
/** Headcount Labs gives 100,000 free records a month (UTC). Runs stop a little before that. */
const MONTHLY_RECORDS = 98_000;

/** The other countries take turns, 2 in each run, so all have a turn about every 2 days. */
const OTHER_COUNTRIES = [
  "GH", "US", "KE", "GB", "ZA", "CA", "RW", "AE", "UG", "DE",
  "TZ", "IE", "SN", "AU", "CI", "NL", "EG", "FR", "MA", "SA",
  "CM", "QA", "ET", "NZ", "ZM", "SE", "BW", "ES", "NA", "IT",
  "BJ", "SG", "TG", "IN", "SL", "PL", "LR", "NO", "GM", "DK",
  "MZ", "BE", "ZW", "CH", "MU", "MY", "TN", "PT", "KW", "BR",
];

/** A job leaves the site this long after it was last seen in the feed. */
const KEEP_DAYS = 21;
const DAY_MS = 24 * 60 * 60 * 1000;
/** All of Nigeria is read again this often, which keeps open jobs on the site. */
const REREAD_MS = 7 * DAY_MS;
/** A run that takes longer than this has died, so a new one may start. */
const LOCK_MS = 10 * 60 * 1000;

type SyncState = {
  /** When Nigeria was last checked for new and closed jobs. */
  checkedAt?: string;
  /** Where the read through all of Nigeria's open jobs has got to. */
  cursor?: string | null;
  readStartedAt?: string;
  nextCountry?: number;
  runningSince?: string | null;
  /** Records read in this calendar month. */
  usage?: { month: string; records: number };
  /** What the last run did, for the admin. */
  lastRun?: { at: string; created: number; updated: number; closed: number; notUsable: number; duplicates: number; errors: string[] };
};

export type HeadcountSyncResult = {
  success: boolean;
  skipped?: string;
  recordsUsed: number;
  created: number;
  updated: number;
  closed: number;
  notUsable: number;
  duplicates: number;
  countries: string[];
  errors: string[];
};

function createSlug(title: string) {
  const base = title.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 150);
  return `${base || "job"}-${randomUUID().slice(0, 8)}`;
}

function jobKey(title: string, company: string | null) {
  return `${title}|${company ?? ""}`.toLowerCase();
}

/** Marks the run as started. Returns null when another run is still going. */
async function startRun(now: Date) {
  const db = getDb();
  await db.insert(jobProviders).values({
    name: "Headcount Labs",
    slug: PROVIDER,
    baseUrl: "https://api.headcountlabs.com",
    apiEndpoint: "/v1/jobs",
    syncFrequencyHours: RUN_EVERY_HOURS,
  }).onConflictDoNothing();

  const running = sql`${jobProviders.authConfig}->>'runningSince'`;
  const [provider] = await db.update(jobProviders)
    .set({ syncFrequencyHours: RUN_EVERY_HOURS, authConfig: sql`COALESCE(${jobProviders.authConfig}, '{}'::jsonb) || jsonb_build_object('runningSince', ${now.toISOString()}::text)` })
    .where(and(
      eq(jobProviders.slug, PROVIDER),
      eq(jobProviders.isActive, true),
      sql`(${running} IS NULL OR (${running})::timestamptz < ${new Date(now.getTime() - LOCK_MS).toISOString()}::timestamptz)`,
    ))
    .returning({ id: jobProviders.id, state: jobProviders.authConfig });
  return provider ? { id: provider.id, state: (provider.state ?? {}) as SyncState } : null;
}

/** Every job needs a company and an account. Outside jobs share the ones used before. */
async function getOwner() {
  const db = getDb();
  const [[system], [previous], [anyCompany], [anyAccount]] = await Promise.all([
    db.select({ id: companies.id }).from(companies).where(eq(companies.slug, "hireuo-system")).limit(1),
    db.select({ companyId: jobs.companyId, createdBy: jobs.createdBy }).from(jobs).where(isNotNull(jobs.providerId)).orderBy(jobs.createdAt).limit(1),
    db.select({ id: companies.id }).from(companies).orderBy(companies.createdAt).limit(1),
    db.select({ id: accounts.id }).from(accounts).orderBy(accounts.createdAt).limit(1),
  ]);
  const companyId = system?.id ?? previous?.companyId ?? anyCompany?.id;
  const createdBy = previous?.createdBy ?? anyAccount?.id;
  if (!companyId || !createdBy) throw new Error("No company or account to add outside jobs to.");
  return { companyId, createdBy };
}

async function saveJobs(input: {
  providerId: string;
  owner: { companyId: string; createdBy: string };
  countryIds: Map<string, string>;
  found: ImportedJob[];
  now: Date;
  result: HeadcountSyncResult;
}) {
  const { providerId, owner, countryIds, now, result } = input;
  let found = [...new Map(input.found.map((job) => [job.externalId, job])).values()];
  if (!found.length) return;
  const db = getDb();

  const [known, elsewhere] = await Promise.all([
    db.select({
      externalId: jobProviderMappings.externalJobId,
      jobId: jobProviderMappings.hireuoJobId,
      syncStatus: jobProviderMappings.syncStatus,
      slug: jobs.slug,
    }).from(jobProviderMappings)
      .innerJoin(jobs, eq(jobProviderMappings.hireuoJobId, jobs.id))
      .where(and(eq(jobProviderMappings.providerId, providerId), inArray(jobProviderMappings.externalJobId, found.map(({ externalId }) => externalId)))),
    // The same job may already be here from the employer.
    db.select({ title: jobs.title, companyName: sql<string | null>`COALESCE(${jobs.companyName}, ${companies.name})`, location: jobs.location })
      .from(jobs).leftJoin(companies, eq(jobs.companyId, companies.id))
      .where(and(
        eq(jobs.status, "published"),
        sql`${jobs.providerId} IS DISTINCT FROM ${providerId}`,
        inArray(sql`lower(${jobs.title})`, [...new Set(found.map(({ title }) => title.toLowerCase()))]),
      )),
  ]);
  const knownById = new Map(known.map((row) => [row.externalId, row]));
  const placesByKey = new Map<string, string[]>();
  for (const job of elsewhere) {
    const key = jobKey(job.title, job.companyName);
    placesByKey.set(key, [...(placesByKey.get(key) ?? []), job.location?.toLowerCase() ?? ""]);
  }
  found = found.filter((job) => {
    if (knownById.has(job.externalId)) return true;
    const isDuplicate = placesByKey.get(jobKey(job.title, job.companyName))
      ?.some((place) => !job.city || !place || place.includes(job.city.toLowerCase()));
    if (isDuplicate) result.duplicates++;
    return !isDuplicate;
  });
  if (!found.length) return;

  const expiresAt = new Date(now.getTime() + KEEP_DAYS * DAY_MS);
  const rows = found.map((job) => ({ job, id: knownById.get(job.externalId)?.jobId ?? randomUUID() }));
  const saveAll = db.insert(jobs).values(rows.map(({ job, id }) => ({
    id,
    companyId: owner.companyId,
    createdBy: owner.createdBy,
    slug: knownById.get(job.externalId)?.slug ?? createSlug(job.title),
    title: job.title,
    companyName: job.companyName,
    description: job.description,
    requirements: job.requirements,
    employmentType: job.employmentType,
    workplaceType: job.workplaceType,
    experienceLevel: job.experienceLevel,
    location: job.location,
    countryId: countryIds.get(job.countryCode) ?? null,
    salaryMin: job.salaryMin,
    salaryMax: job.salaryMax,
    salaryCurrency: job.salaryCurrency,
    originalJobUrl: job.applyUrl,
    applicationUrl: job.applyUrl,
    originalPublishedAt: job.postedAt,
    // The list shows and sorts by this, so it is the day the employer posted the job.
    createdAt: job.postedAt,
    publishedAt: now,
    lastSyncedAt: now,
    updatedAt: now,
    expiresAt,
    providerId,
    externalJobId: job.externalId,
    remoteEligibleCountries: job.workplaceType === "remote" ? [job.countryCode.toLowerCase()] : null,
    metaTitle: `${job.title} at ${job.companyName} | Hireuo`,
    metaDescription: job.description.slice(0, 160),
    status: "published" as const,
  }))).onConflictDoUpdate({
    target: jobs.id,
    // The status stays as it is, so a job that staff closed is not opened again.
    set: Object.fromEntries([
      ["title", jobs.title], ["companyName", jobs.companyName], ["description", jobs.description], ["requirements", jobs.requirements],
      ["employmentType", jobs.employmentType], ["workplaceType", jobs.workplaceType], ["experienceLevel", jobs.experienceLevel],
      ["location", jobs.location], ["countryId", jobs.countryId], ["salaryMin", jobs.salaryMin], ["salaryMax", jobs.salaryMax],
      ["salaryCurrency", jobs.salaryCurrency], ["originalJobUrl", jobs.originalJobUrl], ["applicationUrl", jobs.applicationUrl],
      ["remoteEligibleCountries", jobs.remoteEligibleCountries], ["metaTitle", jobs.metaTitle], ["metaDescription", jobs.metaDescription],
      ["lastSyncedAt", jobs.lastSyncedAt], ["updatedAt", jobs.updatedAt], ["expiresAt", jobs.expiresAt],
    ].map(([key, column]) => [key, sql.raw(`excluded."${(column as typeof jobs.title).name}"`)])),
  });
  const saveLinks = db.insert(jobProviderMappings).values(rows.map(({ job, id }) => ({
    providerId,
    externalJobId: job.externalId,
    externalJobUrl: job.applyUrl,
    applicationUrl: job.applyUrl,
    hireuoJobId: id,
    rawPayload: { sourceProvider: PROVIDER, sourceCountry: job.countryCode, attribution: job.attribution },
    syncStatus: "synced",
    lastSyncedAt: now,
  }))).onConflictDoUpdate({
    target: [jobProviderMappings.providerId, jobProviderMappings.externalJobId],
    set: {
      externalJobUrl: sql`excluded.external_job_url`,
      applicationUrl: sql`excluded.application_url`,
      hireuoJobId: sql`excluded.hireuo_job_id`,
      rawPayload: sql`excluded.raw_payload`,
      syncStatus: "synced",
      lastSyncedAt: now,
      updatedAt: now,
    },
  });
  // Saved together, so a job is never left without its link to the feed.
  await db.batch([saveAll, saveLinks]);

  // Jobs the feed had closed and now lists as open again.
  const reopened = known.flatMap(({ jobId, syncStatus }) => (syncStatus === "deleted" && jobId ? [jobId] : []));
  if (reopened.length) {
    await db.update(jobs).set({ status: "published" }).where(and(inArray(jobs.id, reopened), eq(jobs.status, "closed")));
  }
  const updated = rows.filter(({ job }) => knownById.has(job.externalId)).length;
  result.updated += updated;
  result.created += rows.length - updated;
}

async function closeJobs(providerId: string, externalIds: string[], now: Date) {
  if (!externalIds.length) return 0;
  const db = getDb();
  const closed = await db.update(jobs).set({ status: "closed", updatedAt: now })
    .where(and(eq(jobs.providerId, providerId), inArray(jobs.externalJobId, externalIds), eq(jobs.status, "published")))
    .returning({ externalId: jobs.externalJobId });
  const ids = closed.flatMap(({ externalId }) => (externalId ? [externalId] : []));
  if (ids.length) {
    await db.update(jobProviderMappings).set({ syncStatus: "deleted", updatedAt: now })
      .where(and(eq(jobProviderMappings.providerId, providerId), inArray(jobProviderMappings.externalJobId, ids), ne(jobProviderMappings.syncStatus, "deleted")));
  }
  return ids.length;
}

export async function getHeadcountStatus() {
  const [provider] = await getDb().select({ state: jobProviders.authConfig }).from(jobProviders).where(eq(jobProviders.slug, PROVIDER)).limit(1);
  const state = (provider?.state ?? {}) as SyncState;
  const started = state.runningSince ? new Date(state.runningSince) : null;
  return {
    lastRun: state.lastRun ?? null,
    runningSince: started && Date.now() - started.getTime() < LOCK_MS ? started : null,
    cutOff: Boolean(started && Date.now() - started.getTime() >= LOCK_MS),
    recordsThisMonth: state.usage?.month === new Date().toISOString().slice(0, 7) ? state.usage.records : 0,
  };
}

/** Brings in new jobs, mostly from Nigeria, and takes closed ones off the site. */
export async function syncHeadcountJobs(): Promise<HeadcountSyncResult> {
  const now = new Date();
  const result: HeadcountSyncResult = {
    success: false, recordsUsed: 0, created: 0, updated: 0, closed: 0, notUsable: 0, duplicates: 0, countries: [], errors: [],
  };
  const run = await startRun(now);
  if (!run) return { ...result, success: true, skipped: "Another update is running, or this feed is switched off." };

  const db = getDb();
  const { id: providerId } = run;
  const state: SyncState = { ...run.state };
  const month = now.toISOString().slice(0, 7);
  const usage = state.usage?.month === month ? { ...state.usage } : { month, records: 0 };
  state.usage = usage;
  let stopped = false;

  function countRecords(amount: number) {
    result.recordsUsed += amount;
    usage.records += amount;
  }

  /** Runs one part. A problem in it is noted and the other parts still go on. */
  async function part(name: string, work: () => Promise<void>) {
    if (stopped) return;
    if (usage.records >= MONTHLY_RECORDS) {
      stopped = true;
      result.errors.push("The free records for this month are used up. Updates start again next month.");
      return;
    }
    try {
      await work();
    } catch (error) {
      result.errors.push(`${name}: ${error instanceof Error ? error.message : String(error)}`);
      if (error instanceof HeadcountError && error.stopsRun) stopped = true;
    }
  }

  try {
    const owner = await getOwner();
    const countryIds = new Map((await db.select({ id: countries.id, code: countries.code }).from(countries)).map(({ id, code }) => [code.toUpperCase(), id]));

    const save = async (page: HeadcountJob[], country: string) => {
      countRecords(page.length);
      const found = page.map((job) => normalizeHeadcountJob(job, country, now)).filter((job) => job !== null);
      result.notUsable += page.length - found.length;
      await saveJobs({ providerId, owner, countryIds, found, now, result });
    };

    const home = { country: HOME_COUNTRY, currentness: "current", sort: "updated", limit: String(PAGE_SIZE) };
    let pagesLeft = HOME_PAGES;

    if (state.checkedAt) {
      const since = state.checkedAt;
      let checked = true;
      await part("New jobs in Nigeria", async () => {
        checked = false;
        pagesLeft--;
        // Any past the first page are picked up when all of Nigeria is read again.
        const page = await listHeadcountJobs({ ...home, updated_since: since });
        await save(page.data, HOME_COUNTRY);
        checked = true;
      });
      await part("Closed jobs in Nigeria", async () => {
        const page = await listHeadcountJobIds({ country: HOME_COUNTRY, currentness: "not_current", sort: "updated", updated_since: since, limit: String(PAGE_SIZE) });
        countRecords(page.data.length);
        result.closed = await closeJobs(providerId, page.data.map(({ job_id }) => job_id), now);
      });
      if (checked && !stopped) state.checkedAt = now.toISOString();
    } else {
      state.checkedAt = now.toISOString();
    }

    const readAgain = !state.readStartedAt || now.getTime() - new Date(state.readStartedAt).getTime() > REREAD_MS;
    if (state.cursor || readAgain) {
      await part("Open jobs in Nigeria", async () => {
        if (!state.cursor) state.readStartedAt = now.toISOString();
        while (pagesLeft-- > 0) {
          let page;
          try {
            page = await listHeadcountJobs({ ...home, ...(state.cursor ? { cursor: state.cursor } : {}) });
          } catch (error) {
            // A place in the list that is no longer accepted: start from the top next time.
            if (error instanceof HeadcountError && error.status === 400) Object.assign(state, { cursor: null, readStartedAt: undefined });
            // Nothing was read, so the next run has to start the read.
            else if (!state.cursor) state.readStartedAt = undefined;
            throw error;
          }
          await save(page.data, HOME_COUNTRY);
          state.cursor = page.next_cursor;
          // Kept after every page, so a run that is cut off carries on from here.
          await db.update(jobProviders).set({ authConfig: { ...state } }).where(eq(jobProviders.id, providerId));
          if (!state.cursor) break;
        }
      });
    }

    const first = state.nextCountry ?? 0;
    for (let step = 0; step < COUNTRIES_PER_RUN; step++) {
      const country = OTHER_COUNTRIES[(first + step) % OTHER_COUNTRIES.length];
      await part(country, async () => {
        const page = await listHeadcountJobs({ country, currentness: "current", sort: "updated", limit: String(JOBS_PER_COUNTRY) });
        await save(page.data, country);
        result.countries.push(country);
      });
    }
    if (!stopped) state.nextCountry = (first + COUNTRIES_PER_RUN) % OTHER_COUNTRIES.length;
    result.success = result.errors.length === 0;
  } catch (error) {
    result.errors.push(error instanceof Error ? error.message : String(error));
  } finally {
    const { created, updated, closed, notUsable, duplicates, errors } = result;
    state.lastRun = { at: now.toISOString(), created, updated, closed, notUsable, duplicates, errors: errors.slice(0, 5).map((error) => error.slice(0, 300)) };
    await db.update(jobProviders)
      .set({ authConfig: { ...state, runningSince: null }, updatedAt: new Date(), ...(result.recordsUsed ? { lastSyncedAt: now } : {}) })
      .where(eq(jobProviders.id, providerId));
  }
  return result;
}
