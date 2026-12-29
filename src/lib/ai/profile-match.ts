import type { CandidateProfileInput, JobInput } from "./job-matching-pure";
import { getProfileSearchTerms, isGenericWord, stemWord } from "./job-recommendations-pure";

export type MatchPreferences = {
  state?: string | null;
  country?: string | null;
  workplacePreference?: string | null;
};

type MatchableJob = Pick<
  JobInput,
  "title" | "description" | "requirements" | "location" | "workplaceType" | "experienceLevel"
>;

const MAX_SKILLS = 40;
/** This many of the candidate's skills in one job counts as a full skill match. */
const FULL_SKILL_HITS = 5;
/** Job titles often carry extra words, so this many matching words is a full match. */
const FULL_TITLE_WORDS = 3;

/** Usual years of experience for each level, as [from, to]. */
const LEVEL_YEARS = {
  entry: [0, 2],
  junior: [0, 3],
  mid: [2, 8],
  senior: [5, 100],
  lead: [6, 100],
  executive: [8, 100],
} satisfies Record<string, [number, number]>;

type ExperienceLevel = keyof typeof LEVEL_YEARS;

/** The job levels that suit this many years of experience. */
export function getLevelsForYears(years: number | null | undefined): ExperienceLevel[] {
  if (years === null || years === undefined) return [];
  return (Object.keys(LEVEL_YEARS) as ExperienceLevel[])
    .filter((level) => years >= LEVEL_YEARS[level][0] && years <= LEVEL_YEARS[level][1]);
}

function wordsOf(text: string | null | undefined) {
  return (text ?? "").toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
}

function isWordCharacter(character: string | undefined) {
  return character !== undefined && /[\p{L}\p{N}]/u.test(character);
}

/** True when the text holds the phrase as whole words, so "java" is not found in "javascript". */
export function hasPhrase(text: string, phrase: string) {
  for (let at = text.indexOf(phrase); at !== -1; at = text.indexOf(phrase, at + 1)) {
    if (!isWordCharacter(text[at - 1]) && !isWordCharacter(text[at + phrase.length])) return true;
  }
  return false;
}

/** The words of a job title that say what the work is. */
function getTitleWords(job: MatchableJob) {
  const places = new Set(wordsOf(job.location));
  // Titles such as "Accountant - Lagos (Hybrid)" put the role first.
  const role = job.title.split(/\s[-–—]\s|[|(,]/)[0];
  return [...new Set(
    wordsOf(role)
      .filter((word) => word.length >= 3 && !/^\d+$/.test(word) && !places.has(word) && !isGenericWord(word))
      .map(stemWord),
  )];
}

function getExperienceFit(years: number | null | undefined, level: string | null) {
  const range = level ? LEVEL_YEARS[level as ExperienceLevel] : undefined;
  if (!range || years === null || years === undefined) return null;
  const gap = years < range[0] ? range[0] - years : years > range[1] ? years - range[1] : 0;
  return Math.max(0, 1 - gap * 0.2);
}

function getPlaceFit(job: MatchableJob, preferences: MatchPreferences) {
  const wanted = preferences.workplacePreference;
  const workplaceFit = wanted && wanted !== "any" && job.workplaceType
    ? (wanted === job.workplaceType ? 1 : 0.5)
    : null;
  const state = preferences.state?.trim().toLowerCase();
  const country = preferences.country?.trim().toLowerCase();
  const location = job.location?.toLowerCase();
  let locationFit: number | null = null;
  if (job.workplaceType !== "remote" && location && (state || country)) {
    if (state && hasPhrase(location, state)) locationFit = 1;
    else if (country && hasPhrase(location, country)) locationFit = 0.7;
    else locationFit = 0.1;
  }
  const known = [workplaceFit, locationFit].filter((value): value is number => value !== null);
  return known.length ? known.reduce((sum, value) => sum + value, 0) / known.length : null;
}

/** A score from 1 to 100 and what it is made of. A part is null when there is nothing to compare. */
export type ProfileMatch = {
  score: number;
  parts: { title: number | null; skills: number | null; experience: number | null; location: number | null };
  /** The candidate's own skills that the job asks for, spelled the way they wrote them. */
  matchedSkills: string[];
};

/**
 * Scores jobs from 1 to 100 against a profile, without calling the AI, so every
 * job has a match as soon as the page opens. What the work is and the skills it
 * needs decide the score. Experience and place can only lower it.
 *
 * Returns null when the profile has no role, study or skills to compare yet.
 */
export function createProfileMatcher(
  profile: CandidateProfileInput | null,
  preferences: MatchPreferences = {},
): ((job: MatchableJob) => number) | null {
  const explain = createProfileExplainer(profile, preferences);
  return explain && ((job) => explain(job).score);
}

/** The same match as createProfileMatcher, with the reasons behind the score. */
export function createProfileExplainer(
  profile: CandidateProfileInput | null,
  preferences: MatchPreferences = {},
): ((job: MatchableJob) => ProfileMatch) | null {
  const roles = new Set(getProfileSearchTerms(profile).roles);
  const skills = [...new Set(
    (profile?.skills ?? [])
      .map(({ name }) => name?.trim().toLowerCase() ?? "")
      .filter((name) => name.length >= 2 && name.length <= 60),
  )].slice(0, MAX_SKILLS);
  if (!roles.size && !skills.length) return null;

  const spelling = new Map((profile?.skills ?? []).map(({ name }) => [name?.trim().toLowerCase() ?? "", name?.trim() ?? ""]));
  const toPart = (fit: number | null) => (fit === null ? null : Math.round(fit * 100));
  const titleTerms = new Set([...roles, ...skills.flatMap(wordsOf).map(stemWord)]);

  return (job) => {
    const titleWords = getTitleWords(job);
    const titleFit = titleWords.length
      ? Math.min(1, titleWords.filter((word) => titleTerms.has(word)).length / Math.min(titleWords.length, FULL_TITLE_WORDS))
      : null;

    let skillFit: number | null = null;
    let matched: string[] = [];
    if (skills.length) {
      const text = `${job.title}\n${job.requirements ?? ""}\n${job.description ?? ""}`.toLowerCase();
      matched = skills.filter((skill) => hasPhrase(text, skill));
      skillFit = Math.min(1, matched.length / Math.min(skills.length, FULL_SKILL_HITS));
    }

    const workFit = titleFit === null
      ? skillFit ?? 0
      : skillFit === null
        ? titleFit
        : titleFit * 0.55 + skillFit * 0.45;

    const experienceFit = getExperienceFit(profile?.yearsExperience, job.experienceLevel);
    const placeFit = getPlaceFit(job, preferences);
    const details = [experienceFit, placeFit].filter((value): value is number => value !== null);
    const detailFit = details.length
      ? details.reduce((sum, value) => sum + value, 0) / details.length
      : 1;

    return {
      score: Math.min(100, Math.max(1, Math.round(100 * workFit * (0.7 + 0.3 * detailFit)))),
      parts: { title: toPart(titleFit), skills: toPart(skillFit), experience: toPart(experienceFit), location: toPart(placeFit) },
      matchedSkills: matched.map((skill) => spelling.get(skill) || skill),
    };
  };
}
