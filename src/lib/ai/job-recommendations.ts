import "server-only";

import { and, desc, eq, gt, isNull, notExists, notInArray, or, sql, type SQL } from "drizzle-orm";

import { getDb } from "@/src/lib/db";
import { applications, companies, jobs } from "@/src/lib/db/schema";
import {
  buildJobInput,
  loadCandidateProfileForMatching,
  readSavedMatches,
  scoreJobsInBackground,
} from "./job-matching-service";
import { createProfileExplainer } from "./profile-match";
import { escapeRegex, getProfileSearchTerms, pickRecommendations } from "./job-recommendations-pure";

const POOL_SIZE = 12;
const MAX_RECOMMENDATIONS = 8;
/** Shown instead when nothing is a strong match, so the list is not left empty. */
const MAX_CLOSEST = 4;
const MIN_CLOSEST_SCORE = 20;

/** How a job compares with the candidate's CV and profile. */
export type RecommendationMatch = {
  parts: { label: string; percent: number }[];
  matchedSkills: string[];
  missingSkills: string[];
  explanation: string | null;
  /** False while the AI has not read this job yet and the score is an estimate. */
  byAi: boolean;
};

const jobColumns = {
  id: jobs.id,
  slug: jobs.slug,
  title: jobs.title,
  description: jobs.description,
  requirements: jobs.requirements,
  location: jobs.location,
  workplaceType: jobs.workplaceType,
  employmentType: jobs.employmentType,
  experienceLevel: jobs.experienceLevel,
  salaryMin: jobs.salaryMin,
  salaryMax: jobs.salaryMax,
  salaryCurrency: jobs.salaryCurrency,
  companyName: sql<string | null>`COALESCE(${jobs.companyName}, ${companies.name})`,
};

function sum(parts: SQL[]) {
  return parts.length ? sql.join(parts, sql` + `) : sql`0`;
}

type Preferences = {
  state?: string | null;
  country?: string | null;
  workplacePreference?: string | null;
};

/** Finds the published jobs worth scoring: same line of work first, then same skills. */
async function findCandidateJobs(accountId: string, terms: { roles: string[]; skills: string[] }, preferences: Preferences) {
  const db = getDb();
  const open = [
    eq(jobs.status, "published"),
    or(isNull(jobs.expiresAt), gt(jobs.expiresAt, new Date())),
    // Someone who has applied already knows about the job.
    notExists(db.select({ id: applications.id }).from(applications).where(and(eq(applications.jobId, jobs.id), eq(applications.candidateAccountId, accountId)))),
  ];

  // Where the person wants to work moves a job up the list but never hides it.
  const bonuses = [preferences.state, preferences.country]
    .map((place) => place?.trim())
    .filter((place): place is string => Boolean(place))
    .map((place) => sql`CASE WHEN strpos(lower(${jobs.location}), ${place.toLowerCase()}) > 0 THEN 1 ELSE 0 END`);
  if (["remote", "hybrid", "onsite"].includes(preferences.workplacePreference ?? "")) {
    bonuses.push(sql`CASE WHEN ${jobs.workplaceType}::text = ${preferences.workplacePreference} THEN 1 ELSE 0 END`);
  }

  const search = (matches: SQL[], exclude: string[]) =>
    db
      .select(jobColumns)
      .from(jobs)
      .leftJoin(companies, eq(jobs.companyId, companies.id))
      .where(and(...open, or(...matches), exclude.length ? notInArray(jobs.id, exclude) : undefined))
      .orderBy(
        desc(sum([...matches.map((match) => sql`CASE WHEN ${match} THEN 2 ELSE 0 END`), ...bonuses])),
        desc(jobs.createdAt),
      )
      .limit(POOL_SIZE - exclude.length);

  const byRole = terms.roles.length
    ? await search(terms.roles.map((term) => sql`${jobs.title} ~* ${`\\m${escapeRegex(term)}`}`), [])
    : [];
  const bySkill = terms.skills.length && byRole.length < POOL_SIZE
    ? await search(
        terms.skills.map((skill) =>
          sql`COALESCE(${jobs.requirements}, ${jobs.description}) ~* ${`(^|[^[:alnum:]])${escapeRegex(skill)}([^[:alnum:]]|$)`}`),
        byRole.map(({ id }) => id),
      )
    : [];
  return [
    ...byRole.map((job) => ({ ...job, titleMatches: true })),
    ...bySkill.map((job) => ({ ...job, titleMatches: false })),
  ];
}

/** Recommends open jobs that fit the candidate's CV and profile. */
export async function getRecommendedJobs(accountId: string, preferences: Preferences) {
  const profile = await loadCandidateProfileForMatching(accountId);
  const terms = getProfileSearchTerms(profile);
  if (!profile || (!terms.roles.length && !terms.skills.length)) {
    return { status: "needs_profile" as const, strong: false, jobs: [] };
  }

  const pool = await findCandidateJobs(accountId, terms, preferences);
  if (!pool.length) return { status: "ready" as const, strong: false, jobs: [] };

  const saved = await readSavedMatches(accountId, pool.map(({ id }) => id));
  scoreJobsInBackground({
    accountId,
    jobs: pool.filter(({ id }) => !saved.has(id)).map(buildJobInput),
    candidateProfile: profile,
  });

  const explain = createProfileExplainer(profile, preferences);
  const withMatch = (job: (typeof pool)[number]) => {
    const ai = saved.get(job.id);
    const estimate = explain?.(job);
    const { title = null, skills = null, experience = null, location = null } = estimate?.parts ?? {};
    const estimatedParts = [["Job title", title], ["Skills", skills], ["Experience", experience], ["Location", location]] as const;
    const match: RecommendationMatch = {
      // The parts have to explain the score shown, so the two sources are never mixed.
      parts: ai ? ai.parts : estimatedParts.flatMap(([label, percent]) => (percent === null ? [] : [{ label, percent }])),
      matchedSkills: ai?.matchedSkills.length ? ai.matchedSkills : estimate?.matchedSkills ?? [],
      missingSkills: ai?.missingSkills ?? [],
      explanation: ai?.explanation ?? null,
      byAi: Boolean(ai),
    };
    return { ...job, score: ai?.score ?? estimate?.score ?? null, match };
  };
  const byScore = (a: { score: number | null }, b: { score: number | null }) => (b.score ?? 0) - (a.score ?? 0);

  const picked = pickRecommendations(
    pool.map((job) => ({ ...job, score: saved.get(job.id)?.score ?? null })),
    MAX_RECOMMENDATIONS,
  ).map(withMatch).sort(byScore);
  if (picked.length) return { status: "ready" as const, strong: true, jobs: picked };

  const closest = pool.map(withMatch).filter(({ score }) => (score ?? 0) >= MIN_CLOSEST_SCORE).sort(byScore).slice(0, MAX_CLOSEST);
  return { status: "ready" as const, strong: false, jobs: closest };
}
