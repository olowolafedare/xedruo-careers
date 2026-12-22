import "server-only";

import { and, desc, eq, gt, sql } from "drizzle-orm";

import { getDb } from "../db";
import {
  accounts,
  candidateDocuments,
  candidateProfiles,
  hireuoJobCompatibility,
  jobs,
} from "../db/schema";
import {
  AiUnavailableError,
  askXedrionMatching,
  type JobMatchingScore,
} from "./xedrion-client";

const JOB_MATCHING_SCHEMA_VERSION = "hireuo-job-matching/v1";
const COMPATIBILITY_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const BATCH_MAX_CONCURRENCY = 4;
const MATCHING_TIMEOUT_MS = 60000;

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
  account_id: string;
  job_id: string;
  overall_score: number;
  confidence: number | null;
  matched_skills: unknown;
  missing_skills: unknown;
  score_breakdown: unknown;
  explanation: string | null;
  schema_version: string;
  provider: string | null;
  model: string | null;
  computed_at: Date;
  expires_at: Date;
}): StoredCompatibility {
  return {
    accountId: row.account_id,
    jobId: row.job_id,
    overallScore: row.overall_score,
    confidence: row.confidence ?? null,
    explanation: row.explanation ?? null,
    matchedSkills: Array.isArray(row.matched_skills)
      ? (row.matched_skills as unknown[]).filter((s): s is string => typeof s === "string")
      : [],
    missingSkills: Array.isArray(row.missing_skills)
      ? (row.missing_skills as unknown[]).filter((s): s is string => typeof s === "string")
      : [],
    scoreBreakdown: {
      skills: typeof (row.score_breakdown as Record<string, unknown> | null)?.skills === "number"
        ? (row.score_breakdown as Record<string, unknown>).skills
        : null,
      experience: typeof (row.score_breakdown as Record<string, unknown> | null)?.experience === "number"
        ? (row.score_breakdown as Record<string, unknown>).experience
        : null,
      education: typeof (row.score_breakdown as Record<string, unknown> | null)?.education === "number"
        ? (row.score_breakdown as Record<string, unknown>).education
        : null,
      location: typeof (row.score_breakdown as Record<string, unknown> | null)?.location === "number"
        ? (row.score_breakdown as Record<string, unknown>).location
        : null,
      salary: typeof (row.score_breakdown as Record<string, unknown> | null)?.salary === "number"
        ? (row.score_breakdown as Record<string, unknown>).salary
        : null,
    },
    schemaVersion: row.schema_version,
    provider: row.provider,
    model: row.model,
    computedAt: row.computed_at,
    expiresAt: row.expires_at,
    isStale: isExpired(row.expires_at),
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
  const conditions: Array<unknown> = [];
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
    timeoutMs: MATCHING_TIMEOUT_MS,
  });

  await storeCompatibility({
    accountId,
    jobId,
    score: upstream.score,
    schemaVersion: upstream.schemaVersion ?? JOB_MATCHING_SCHEMA_VERSION,
    provider: upstream.provider,
    model: upstream.model,
  });

  return {
    accountId,
    jobId,
    score: upstream.score,
    fromCache: false,
    provider: upstream.provider,
    model: upstream.model,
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

  async function worker(): Promise<void> {
    while (index < toCompute.length) {
      const jobIndex = index++;
      const job = toCompute[jobIndex];
      try {
        const result = await computeCompatibility({
          accountId,
          jobId: job.id,
          candidateProfile,
          job,
          forceRefresh: true,
        });
        results.push(result);
      } catch (error) {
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
export function buildCandidateProfileFromCv(input: {
  cvExtraction: Record<string, unknown>;
  profile?: {
    fullName?: string | null;
    headline?: string | null;
    summary?: string | null;
    yearsExperience?: number | null;
    workplacePreference?: string | null;
  } | null;
  skills?: Array<{ name: string | null; category: string | null; proficiency: string | null }> | null;
  workExperience?: Array<{ title: string | null; company: string | null; responsibilities: string | null }> | null;
  education?: Array<{ degree: string | null; institution: string | null; fieldOfStudy: string | null }> | null;
  certifications?: Array<{ name: string | null }> | null;
}) {
  const cv = input.cvExtraction;
  const asStr = (v: unknown): string | null =>
    typeof v === "string" ? v.trim() || null : null;
  const asNum = (v: unknown): number | null =>
    typeof v === "number" && Number.isFinite(v) ? Math.trunc(v) : null;

  return {
    fullName: input.profile?.fullName ?? asStr(cv.fullName) ?? null,
    headline: input.profile?.headline ?? asStr(cv.headline) ?? null,
    summary: input.profile?.summary ?? asStr(cv.summary) ?? null,
    yearsExperience: input.profile?.yearsExperience ?? asNum(cv.yearsExperience) ?? null,
    skills: input.skills ?? (Array.isArray(cv.skills) ? cv.skills.map((s: Record<string, unknown>) => ({
      name: asStr(s.name) ?? null,
      category: asStr(s.category) ?? null,
      proficiency: asStr(s.proficiency) ?? null,
    })) : []),
    workExperience: input.workExperience ?? (Array.isArray(cv.workExperience) ? cv.workExperience.map((w: Record<string, unknown>) => ({
      title: asStr(w.title) ?? null,
      company: asStr(w.company) ?? null,
      responsibilities: asStr(w.responsibilities) ?? null,
    })) : []),
    education: input.education ?? (Array.isArray(cv.education) ? cv.education.map((e: Record<string, unknown>) => ({
      degree: asStr(e.degree) ?? null,
      institution: asStr(e.institution) ?? null,
      fieldOfStudy: asStr(e.fieldOfStudy) ?? null,
    })) : []),
    certifications: input.certifications ?? (Array.isArray(cv.certifications) ? cv.certifications.map((c: Record<string, unknown>) => ({
      name: asStr(c.name) ?? null,
    })) : []),
  };
}

/**
 * Build a job input for matching from a jobs table row.
 */
export function buildJobInput(job: {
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
}) {
  return {
    id: job.id,
    title: job.title,
    description: job.description,
    requirements: job.requirements,
    employmentType: job.employmentType,
    workplaceType: job.workplaceType,
    location: job.location,
    salaryMin: job.salaryMin,
    salaryMax: job.salaryMax,
    salaryCurrency: job.salaryCurrency,
    experienceLevel: job.experienceLevel,
  };
}
