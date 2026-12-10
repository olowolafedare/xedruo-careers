/**
 * Input parsing for the Xedrion partner API. Pure functions with no server
 * imports, so they can be unit tested on their own.
 */

export const WORKPLACE_TYPES = ["onsite", "remote", "hybrid"] as const;
export const EMPLOYMENT_TYPES = [
  "full_time",
  "part_time",
  "contract",
  "temporary",
  "internship",
  "freelance",
] as const;

export type WorkplaceType = (typeof WORKPLACE_TYPES)[number];
export type EmploymentType = (typeof EMPLOYMENT_TYPES)[number];

export type JobSearchParams = {
  /** Up to 6 keywords; every keyword must match the title, company or description. */
  keywords: string[];
  location: string | null;
  workplace: WorkplaceType | null;
  employmentType: EmploymentType | null;
  page: number;
  pageSize: number;
};

export const MAX_PAGE_SIZE = 20;
const MAX_PAGE = 50;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_PATTERN.test(value);
}

function boundedInt(raw: string | null, fallback: number, max: number): number {
  if (!raw || !/^\d{1,4}$/.test(raw)) return fallback;
  const value = Number(raw);
  return value >= 1 && value <= max ? value : fallback;
}

/** Strips characters that have meaning inside SQL LIKE patterns. */
export function likeSafe(value: string): string {
  return value.replace(/[%_\\]/g, " ").replace(/\s+/g, " ").trim();
}

export function parseJobSearchParams(searchParams: URLSearchParams): JobSearchParams {
  const keywords = likeSafe((searchParams.get("q") ?? "").slice(0, 200))
    .toLowerCase()
    .split(" ")
    .filter((word) => word.length >= 2)
    .slice(0, 6);

  const location = likeSafe((searchParams.get("location") ?? "").slice(0, 80)) || null;

  const workplaceRaw = searchParams.get("workplace");
  const workplace = (WORKPLACE_TYPES as readonly string[]).includes(workplaceRaw ?? "")
    ? (workplaceRaw as WorkplaceType)
    : null;

  const typeRaw = searchParams.get("type");
  const employmentType = (EMPLOYMENT_TYPES as readonly string[]).includes(typeRaw ?? "")
    ? (typeRaw as EmploymentType)
    : null;

  return {
    keywords,
    location,
    workplace,
    employmentType,
    page: boundedInt(searchParams.get("page"), 1, MAX_PAGE),
    pageSize: boundedInt(searchParams.get("pageSize"), 10, MAX_PAGE_SIZE),
  };
}

const APPLICATION_STATUS_LABELS: Record<string, string> = {
  submitted: "Submitted",
  under_review: "Under review",
  shortlisted: "Shortlisted",
  assessment: "Assessment",
  interview: "Interview",
  offered: "Offer made",
  hired: "Hired",
  rejected: "Not selected",
  withdrawn: "Withdrawn",
};

export function applicationStatusLabel(status: string): string {
  return APPLICATION_STATUS_LABELS[status] ?? status;
}

const EMPLOYMENT_LABELS: Record<string, string> = {
  full_time: "Full-time",
  part_time: "Part-time",
  contract: "Contract",
  temporary: "Temporary",
  internship: "Internship",
  freelance: "Freelance",
};

const WORKPLACE_LABELS: Record<string, string> = {
  onsite: "On-site",
  remote: "Remote",
  hybrid: "Hybrid",
};

export function employmentLabel(type: string | null): string | null {
  return type ? EMPLOYMENT_LABELS[type] ?? type : null;
}

export function workplaceLabel(type: string | null): string | null {
  return type ? WORKPLACE_LABELS[type] ?? type : null;
}

/** "Lagos, Nigeria", "Remote", or null. */
export function formatLocation(job: {
  workplaceType: string | null;
  location: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
}): string | null {
  const place = job.location?.trim() || [job.city, job.state, job.country].filter(Boolean).join(", ");
  if (job.workplaceType === "remote") return place ? `Remote (${place})` : "Remote";
  return place || null;
}

/** First ~300 characters of a description, cut at a word boundary. */
export function summarize(text: string | null, max = 300): string {
  const clean = (text ?? "").replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  const lastSpace = cut.lastIndexOf(" ");
  return (lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut) + "…";
}
