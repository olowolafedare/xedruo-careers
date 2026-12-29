import { after } from "next/server";
import { and, desc, eq, gt, inArray } from "drizzle-orm";

import { getDb } from "../db";
import {
  candidateCertifications,
  candidateEducationRecords,
  candidateProfiles,
  candidateSkillRecords,
  candidateWorkExperiences,
  hireuoJobCompatibility,
} from "../db/schema";
import {
  buildCandidateProfileFromCv,
  buildJobInput,
  scoreColor,
  toPercent,
  type CandidateProfileInput,
  type JobInput,
} from "./job-matching-pure";

export { buildCandidateProfileFromCv, buildJobInput, scoreColor };
import {
  askXedrionMatching,
  type JobMatchingScore,
} from "./xedrion-client";

const JOB_MATCHING_SCHEMA_VERSION = "hireuo-job-matching/v1";
const COMPATIBILITY_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const BATCH_MAX_CONCURRENCY = 4;
const MATCHING_TIMEOUT_MS = 60000;
/** Work done after the page is sent only gets a short time on the server. */
const BACKGROUND_TIMEOUT_MS = 25_000;
/** After this many failures in one batch the AI is down or busy, so stop asking. */
const BACKGROUND_MAX_FAILURES = 3;

export type StoredCompatibility = {
  accountId: string;
  jobId: string;
  overallScore: number;
  confidence: number | null;
  explanation: string | null;
  matchedSkills: string[];
  missingSkills: string[];
  scoreBreakdown: {
    skills: number | null;
    experience: number | null;
    education: number | null;
    location: number | null;
    salary: number | null;
  };
  schemaVersion: string;
  provider: string | null;
  model: string | null;
  computedAt: Date;
  expiresAt: Date;
  isStale: boolean;
};

export type CompatibilityResult = {
  accountId: string;
  jobId: string;
  score: JobMatchingScore;
  fromCache: boolean;
  provider: string | null;
  model: string | null;
};

function nowMs() {
  return Date.now();
}

function isExpired(expiresAt: Date | null): boolean {
  if (!expiresAt) return true;
  return expiresAt.getTime() <= nowMs();
}

function toStoredCompatibility(row: {
  accountId: string;
  jobId: string;
  overallScore: number;
  confidence: number | null;
  matchedSkills: unknown;
  missingSkills: unknown;
  scoreBreakdown: unknown;
  explanation: string | null;
  schemaVersion: string;
  provider: string | null;
  model: string | null;
  computedAt: Date;
  expiresAt: Date;
}): StoredCompatibility {
  const breakdown = row.scoreBreakdown as
    | { skills?: unknown; experience?: unknown; education?: unknown; location?: unknown; salary?: unknown }
    | null
    | undefined;
  const asNum = (v: unknown): number | null =>
    typeof v === "number" ? v : null;
  return {
    accountId: row.accountId,
    jobId: row.jobId,
    overallScore: row.overallScore,
    confidence: row.confidence ?? null,
    explanation: row.explanation ?? null,
    matchedSkills: Array.isArray(row.matchedSkills)
      ? (row.matchedSkills as unknown[]).filter((s): s is string => typeof s === "string")
      : [],
    missingSkills: Array.isArray(row.missingSkills)
      ? (row.missingSkills as unknown[]).filter((s): s is string => typeof s === "string")
      : [],
    scoreBreakdown: {
      skills: breakdown ? asNum(breakdown.skills) : null,
      experience: breakdown ? asNum(breakdown.experience) : null,
      education: breakdown ? asNum(breakdown.education) : null,
      location: breakdown ? asNum(breakdown.location) : null,
      salary: breakdown ? asNum(breakdown.salary) : null,
    },
    schemaVersion: row.schemaVersion,
    provider: row.provider,
    model: row.model,
    computedAt: row.computedAt,
    expiresAt: row.expiresAt,
    isStale: isExpired(row.expiresAt),
  };
}

/**
 * Fetch a cached (non-expired) compatibility score for an account/job pair.
 */
export async function getCachedCompatibility(
  accountId: string,
  jobId: string,
): Promise<StoredCompatibility | null> {
  const db = getDb();
  const [row] = await db
    .select()
    .from(hireuoJobCompatibility)
    .where(
      and(
        eq(hireuoJobCompatibility.accountId, accountId),
        eq(hireuoJobCompatibility.jobId, jobId),
        gt(hireuoJobCompatibility.expiresAt, new Date()),
      ),
    )
    .orderBy(desc(hireuoJobCompatibility.computedAt))
    .limit(1);
  if (!row) return null;
  return toStoredCompatibility(row);
}

/**
 * Store (upsert) a computed compatibility score in the cache table.
 */
export async function storeCompatibility(input: {
  accountId: string;
  jobId: string;
  score: JobMatchingScore;
  schemaVersion: string;
  provider: string | null;
  model: string | null;
  ttlMs?: number;
}): Promise<void> {
  const db = getDb();
  const ttlMs = input.ttlMs ?? COMPATIBILITY_TTL_MS;
  const expiresAt = new Date(nowMs() + ttlMs);
  await db
    .insert(hireuoJobCompatibility)
    .values({
      accountId: input.accountId,
      jobId: input.jobId,
      overallScore: input.score.overallScore,
      confidence: input.score.confidence ?? null,
      matchedSkills: input.score.matchedSkills,
      missingSkills: input.score.missingSkills,
      scoreBreakdown: input.score.scoreBreakdown,
      explanation: input.score.explanation ?? null,
      schemaVersion: input.schemaVersion,
      provider: input.provider ?? null,
      model: input.model ?? null,
      expiresAt,
    })
    .onConflictDoUpdate({
      target: [hireuoJobCompatibility.accountId, hireuoJobCompatibility.jobId],
      set: {
        overallScore: input.score.overallScore,
        confidence: input.score.confidence ?? null,
        matchedSkills: input.score.matchedSkills,
        missingSkills: input.score.missingSkills,
        scoreBreakdown: input.score.scoreBreakdown,
        explanation: input.score.explanation ?? null,
        schemaVersion: input.schemaVersion,
        provider: input.provider ?? null,
        model: input.model ?? null,
        computedAt: new Date(),
        expiresAt,
      },
    });
}

/**
 * Invalidate (delete) cached compatibility scores for an account across all jobs,
 * or for a specific job across all accounts.
 */
export async function invalidateCompatibility(input: {
  accountId?: string;
  jobId?: string;
}): Promise<number> {
  const db = getDb();
  const conditions: Array<ReturnType<typeof eq>> = [];
  if (input.accountId) conditions.push(eq(hireuoJobCompatibility.accountId, input.accountId));
  if (input.jobId) conditions.push(eq(hireuoJobCompatibility.jobId, input.jobId));
  if (!conditions.length) return 0;
  const result = await db
    .delete(hireuoJobCompatibility)
    .where(and(...conditions));
  return (result.rowCount ?? 0) as number;
}

/**
 * Compute (or fetch from cache) a compatibility score for one account/job pair.
 * If no valid cache entry exists, calls Xedrion AI and stores the result.
 */
export async function computeCompatibility(input: {
  accountId: string;
  jobId: string;
  candidateProfile: {
    fullName?: string | null;
    headline?: string | null;
    summary?: string | null;
    yearsExperience?: number | null;
    skills?: Array<{ name: string | null; category: string | null; proficiency: string | null }>;
    workExperience?: Array<{ title: string | null; company: string | null; responsibilities: string | null }>;
    education?: Array<{ degree: string | null; institution: string | null; fieldOfStudy: string | null }>;
    certifications?: Array<{ name: string | null }>;
  };
  job: {
    id: string;
    title: string;
    description: string | null;
    requirements: string | null;
    employmentType: string | null;
    workplaceType: string | null;
    location: string | null;
    salaryMin: number | null;
    salaryMax: number | null;
    salaryCurrency: string | null;
    experienceLevel: string | null;
  };
  forceRefresh?: boolean;
  timeoutMs?: number;
}): Promise<CompatibilityResult> {
  const { accountId, jobId, job, candidateProfile, forceRefresh } = input;

  if (!forceRefresh) {
    const cached = await getCachedCompatibility(accountId, jobId);
    if (cached && !cached.isStale) {
      return {
        accountId,
        jobId,
        score: {
          overallScore: cached.overallScore,
          confidence: cached.confidence,
          explanation: cached.explanation,
          matchedSkills: cached.matchedSkills,
          missingSkills: cached.missingSkills,
          scoreBreakdown: cached.scoreBreakdown,
        },
        fromCache: true,
        provider: cached.provider,
        model: cached.model,
      };
    }
  }

  const upstream = await askXedrionMatching({
    candidateProfile,
    job,
    jobId,
    timeoutMs: input.timeoutMs ?? MATCHING_TIMEOUT_MS,
  });

  await storeCompatibility({
    accountId,
    jobId,
    score: upstream.score,
    schemaVersion: upstream.schemaVersion ?? JOB_MATCHING_SCHEMA_VERSION,
    provider: upstream.provider,
    model: upstream.model ?? null,
  });

  return {
    accountId,
    jobId,
    score: upstream.score,
    fromCache: false,
    provider: upstream.provider,
    model: upstream.model ?? null,
  };
}

/**
 * Compute compatibility scores for multiple jobs for a single account.
 * Results are computed with bounded concurrency. Individual failures do not
 * abort the whole batch; failed entries are returned with `error` set.
 */
export async function computeBatchCompatibility(input: {
  accountId: string;
  jobs: Array<{
    id: string;
    title: string;
    description: string | null;
    requirements: string | null;
    employmentType: string | null;
    workplaceType: string | null;
    location: string | null;
    salaryMin: number | null;
    salaryMax: number | null;
    salaryCurrency: string | null;
    experienceLevel: string | null;
  }>;
  candidateProfile: {
    fullName?: string | null;
    headline?: string | null;
    summary?: string | null;
    yearsExperience?: number | null;
    skills?: Array<{ name: string | null; category: string | null; proficiency: string | null }>;
    workExperience?: Array<{ title: string | null; company: string | null; responsibilities: string | null }>;
    education?: Array<{ degree: string | null; institution: string | null; fieldOfStudy: string | null }>;
    certifications?: Array<{ name: string | null }>;
  };
  forceRefresh?: boolean;
  timeoutMs?: number;
  /** Stops after this many failures. The jobs left over are not in the results. */
  maxFailures?: number;
}): Promise<Array<CompatibilityResult & { error?: string }>> {
  const { accountId, jobs, candidateProfile, forceRefresh } = input;

  // First pass: serve from cache where possible.
  const results: Array<CompatibilityResult & { error?: string }> = [];
  const toCompute: Array<{ id: string; title: string; description: string | null; requirements: string | null; employmentType: string | null; workplaceType: string | null; location: string | null; salaryMin: number | null; salaryMax: number | null; salaryCurrency: string | null; experienceLevel: string | null }> = [];

  for (const job of jobs) {
    if (!forceRefresh) {
      const cached = await getCachedCompatibility(accountId, job.id);
      if (cached && !cached.isStale) {
        results.push({
          accountId,
          jobId: job.id,
          score: {
            overallScore: cached.overallScore,
            confidence: cached.confidence,
            explanation: cached.explanation,
            matchedSkills: cached.matchedSkills,
            missingSkills: cached.missingSkills,
            scoreBreakdown: cached.scoreBreakdown,
          },
          fromCache: true,
          provider: cached.provider,
          model: cached.model,
        });
        continue;
      }
    }
    toCompute.push(job);
  }

  // Second pass: compute missing ones with bounded concurrency.
  const semaphore = new Array(BATCH_MAX_CONCURRENCY).fill(null);
  let index = 0;
  let failures = 0;

  async function worker(): Promise<void> {
    while (index < toCompute.length && failures < (input.maxFailures ?? Infinity)) {
      const jobIndex = index++;
      const job = toCompute[jobIndex];
      try {
        const result = await computeCompatibility({
          accountId,
          jobId: job.id,
          candidateProfile,
          job,
          forceRefresh: true,
          timeoutMs: input.timeoutMs,
        });
        results.push(result);
      } catch (error) {
        failures++;
        results.push({
          accountId,
          jobId: job.id,
          score: {
            overallScore: 0,
            confidence: null,
            explanation: null,
            matchedSkills: [],
            missingSkills: [],
            scoreBreakdown: { skills: null, experience: null, education: null, location: null, salary: null },
          },
          fromCache: false,
          provider: null,
          model: null,
          error: error instanceof Error ? error.message : "Unknown error",
        });
      }
    }
  }

  await Promise.all(semaphore.map(() => worker()));

  // Sort results to match input job order.
  const jobOrder = new Map(jobs.map((j, i) => [j.id, i]));
  results.sort((a, b) => (jobOrder.get(a.jobId) ?? 0) - (jobOrder.get(b.jobId) ?? 0));

  return results;
}

/** AI scores already saved for these jobs. */
export async function readSavedScores(accountId: string, jobIds: string[]): Promise<Map<string, number>> {
  if (!jobIds.length) return new Map();
  const rows = await getDb()
    .select({ jobId: hireuoJobCompatibility.jobId, score: hireuoJobCompatibility.overallScore })
    .from(hireuoJobCompatibility)
    .where(and(
      eq(hireuoJobCompatibility.accountId, accountId),
      inArray(hireuoJobCompatibility.jobId, jobIds),
      gt(hireuoJobCompatibility.expiresAt, new Date()),
    ));
  return new Map(rows.map(({ jobId, score }) => [jobId, Math.max(1, score)]));
}

export type SavedMatch = {
  score: number;
  parts: { label: string; percent: number }[];
  matchedSkills: string[];
  missingSkills: string[];
  explanation: string | null;
};

/** AI scores already saved for these jobs, with the AI's reasons for each. */
export async function readSavedMatches(accountId: string, jobIds: string[]): Promise<Map<string, SavedMatch>> {
  if (!jobIds.length) return new Map();
  const rows = await getDb()
    .select()
    .from(hireuoJobCompatibility)
    .where(and(
      eq(hireuoJobCompatibility.accountId, accountId),
      inArray(hireuoJobCompatibility.jobId, jobIds),
      gt(hireuoJobCompatibility.expiresAt, new Date()),
    ));
  return new Map(rows.map((row) => {
    const match = toStoredCompatibility(row);
    const { skills, experience, education, location, salary } = match.scoreBreakdown;
    const parts = [["Skills", skills], ["Experience", experience], ["Education", education], ["Location", location], ["Salary", salary]] as const;
    return [match.jobId, {
      score: Math.max(1, match.overallScore),
      parts: parts.flatMap(([label, value]) => {
        const percent = toPercent(value);
        return percent === null ? [] : [{ label, percent }];
      }),
      matchedSkills: match.matchedSkills,
      missingSkills: match.missingSkills,
      explanation: match.explanation,
    }];
  }));
}

/**
 * Asks the AI to score jobs once the page has been sent, so nobody waits for it.
 * The scores are saved and used from the next visit on.
 */
export function scoreJobsInBackground(input: {
  accountId: string;
  jobs: JobInput[];
  candidateProfile: CandidateProfileInput;
}) {
  if (!input.jobs.length) return;
  after(async () => {
    try {
      const results = await computeBatchCompatibility({
        ...input,
        timeoutMs: BACKGROUND_TIMEOUT_MS,
        maxFailures: BACKGROUND_MAX_FAILURES,
      });
      const errors = results.flatMap(({ error }) => (error ? [error] : []));
      if (errors.length) {
        console.error(`AI could not score ${errors.length} of ${input.jobs.length} jobs:`, [...new Set(errors)].join(" | "));
      }
    } catch (error) {
      console.error("AI job scoring failed:", error);
    }
  });
}

/**
 * Refresh all compatibility scores for an account (called by cron or explicit
 * invalidation). Returns the number of scores refreshed.
 */
export async function refreshAccountCompatibility(input: {
  accountId: string;
  limit?: number;
}): Promise<number> {
  const db = getDb();
  const limit = Math.min(Math.max(input.limit ?? 50, 1), 200);

  const rows = await db
    .select({ jobId: hireuoJobCompatibility.jobId })
    .from(hireuoJobCompatibility)
    .where(eq(hireuoJobCompatibility.accountId, input.accountId))
    .limit(limit);

  let refreshed = 0;
  for (const row of rows) {
    // Delete stale entries so they get recomputed on next read.
    await db
      .delete(hireuoJobCompatibility)
      .where(
        and(
          eq(hireuoJobCompatibility.accountId, input.accountId),
          eq(hireuoJobCompatibility.jobId, row.jobId),
        ),
      );
    refreshed++;
  }
  return refreshed;
}

/**
 * Build a candidate profile input for matching from CV extraction data and
 * profile sections, preferring non-null values from sections.
 */

/**
 * Load a candidate's profile and related sections from the DB, shaped for
 * job matching. Returns null when the account has no profile.
 */
export async function loadCandidateProfileForMatching(accountId: string) {
  const db = getDb();
  const [profile] = await db
    .select()
    .from(candidateProfiles)
    .where(eq(candidateProfiles.accountId, accountId))
    .limit(1);
  if (!profile) return null;

  const [skills, workExperiences, education, certifications] = await Promise.all([
    db
      .select()
      .from(candidateSkillRecords)
      .where(eq(candidateSkillRecords.profileId, profile.id))
      .orderBy(candidateSkillRecords.sortOrder),
    db
      .select()
      .from(candidateWorkExperiences)
      .where(eq(candidateWorkExperiences.profileId, profile.id))
      .orderBy(candidateWorkExperiences.sortOrder),
    db
      .select()
      .from(candidateEducationRecords)
      .where(eq(candidateEducationRecords.profileId, profile.id))
      .orderBy(candidateEducationRecords.sortOrder),
    db
      .select()
      .from(candidateCertifications)
      .where(eq(candidateCertifications.profileId, profile.id))
      .orderBy(candidateCertifications.sortOrder),
  ]);

  return {
    fullName: profile.fullName ?? null,
    headline: profile.headline ?? null,
    summary: profile.summary ?? null,
    yearsExperience: profile.yearsExperience ?? null,
    skills: skills.map((s) => ({
      name: s.name ?? null,
      category: s.category ?? null,
      proficiency: s.proficiency ?? null,
    })),
    workExperience: workExperiences.map((w) => ({
      title: w.title ?? null,
      company: w.company ?? null,
      responsibilities: w.responsibilities ?? null,
    })),
    education: education.map((e) => ({
      degree: e.degree ?? null,
      institution: e.institution ?? null,
      fieldOfStudy: e.fieldOfStudy ?? null,
    })),
    certifications: certifications.map((c) => ({
      name: c.name ?? null,
    })),
  };
}
