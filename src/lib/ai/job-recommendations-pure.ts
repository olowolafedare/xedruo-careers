import type { CandidateProfileInput } from "./job-matching-pure";

/** Only jobs the AI scores at or above this match are recommended. */
export const MIN_RECOMMENDED_SCORE = 60;

const MAX_ROLE_TERMS = 8;
const MAX_SKILL_TERMS = 12;

// Words that say how senior a role is, not what the work is.
const GENERIC_WORDS = new Set([
  "senior", "junior", "lead", "leader", "head", "chief", "principal", "assistant", "associate",
  "deputy", "manager", "management", "officer", "specialist", "consultant", "consulting",
  "executive", "director", "supervisor", "coordinator", "intern", "internship", "trainee",
  "graduate", "entry", "level", "staff", "professional", "experienced", "certified", "expert",
  "team", "member", "worker", "and", "the", "for", "with", "over", "years", "year", "experience",
  "full", "part", "time", "remote", "freelance", "contract", "self", "employed", "seeking",
  "looking", "skilled", "qualified", "dedicated", "passionate", "motivated", "results", "driven",
]);

export function isGenericWord(word: string) {
  return GENERIC_WORDS.has(word);
}

/** "accountant" and "accounting" both become "account". */
export function stemWord(word: string) {
  if (word.length < 6) return word;
  const stem = word.replace(/(ants?|ings?|ists?|ers?|ors?|ments?|s)$/u, "");
  return stem.length >= 4 ? stem : word;
}

function addWords(terms: Set<string>, text: string | null | undefined) {
  for (const word of (text ?? "").toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []) {
    if (word.length < 3 || /^\d+$/.test(word) || GENERIC_WORDS.has(word)) continue;
    terms.add(stemWord(word));
  }
}

/** What to search the job list for, taken from the candidate's CV and profile. */
export function getProfileSearchTerms(profile: CandidateProfileInput | null) {
  const roles = new Set<string>();
  for (const { title } of (profile?.workExperience ?? []).slice(0, 3)) addWords(roles, title);
  // A headline can be a whole sentence, and its opening words name the role.
  addWords(roles, profile?.headline?.split(/[|,.\n•]/)[0]?.slice(0, 80));
  // Someone without work history is best described by what they studied.
  if (!roles.size) for (const { fieldOfStudy } of profile?.education ?? []) addWords(roles, fieldOfStudy);

  const skills = new Set<string>();
  for (const { name } of profile?.skills ?? []) {
    const skill = name?.trim().toLowerCase();
    if (skill && skill.length >= 2 && skill.length <= 60) skills.add(skill);
  }
  return {
    roles: [...roles].slice(0, MAX_ROLE_TERMS),
    skills: [...skills].slice(0, MAX_SKILL_TERMS),
  };
}

export function escapeRegex(value: string) {
  return value.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&");
}

export type JobMatch = {
  /** AI match from 0 to 100, or null when the AI has not scored this job. */
  score: number | null;
  titleMatches: boolean;
};

/**
 * Keeps strong AI matches, best first. A job the AI could not score yet is kept
 * only when its title is the candidate's own line of work, and is listed last.
 */
export function pickRecommendations<T extends JobMatch>(matches: T[], limit: number): T[] {
  return matches
    .filter(({ score, titleMatches }) => (score === null ? titleMatches : score >= MIN_RECOMMENDED_SCORE))
    .sort((a, b) => (b.score ?? -1) - (a.score ?? -1))
    .slice(0, limit);
}
