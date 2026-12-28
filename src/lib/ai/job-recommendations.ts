import "server-only";

import { and, desc, eq, gt, isNull, notInArray, or, sql, type SQL } from "drizzle-orm";

import { getDb } from "@/src/lib/db";
import { companies, jobs } from "@/src/lib/db/schema";
import {
  buildJobInput,
  loadCandidateProfileForMatching,
  readSavedScores,
  scoreJobsInBackground,
} from "./job-matching-service";
import { createProfileMatcher } from "./profile-match";
import { escapeRegex, getProfileSearchTerms, pickRecommendations } from "./job-recommendations-pure";

const POOL_SIZE = 12;
const MAX_RECOMMENDATIONS = 8;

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
async function findCandidateJobs(terms: { roles: string[]; skills: string[] }, preferences: Preferences) {
  const db = getDb();
  const open = [eq(jobs.status, "published"), or(isNull(jobs.expiresAt), gt(jobs.expiresAt, new Date()))];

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
    return { status: "needs_profile" as const, jobs: [] };
  }

  const pool = await findCandidateJobs(terms, preferences);
  if (!pool.length) return { status: "ready" as const, jobs: [] };

  const saved = await readSavedScores(accountId, pool.map(({ id }) => id));
  scoreJobsInBackground({
    accountId,
    jobs: pool.filter(({ id }) => !saved.has(id)).map(buildJobInput),
    candidateProfile: profile,
  });

  const estimate = createProfileMatcher(profile, preferences);
  return {
    status: "ready" as const,
    jobs: pickRecommendations(
      pool.map((job) => ({ ...job, score: saved.get(job.id) ?? null })),
      MAX_RECOMMENDATIONS,
    )
      .map((job) => ({ ...job, score: job.score ?? estimate?.(job) ?? null }))
      .sort((a, b) => (b.score ?? 0) - (a.score ?? 0)),
  };
}
