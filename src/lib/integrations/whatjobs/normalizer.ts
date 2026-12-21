import type { ProviderJob } from "@/src/lib/job-providers/types";
import type { WhatJobsJob } from "./types";

export interface NormalizedWhatJobsJob extends ProviderJob {
  sourceCountry: string;
  sourcePublisherId: string;
}

export function normalizeWhatJobsJob(
  job: WhatJobsJob,
  countryCode: string,
  publisherId: string,
): NormalizedWhatJobsJob {
  return {
    externalId: job.id,
    title: job.title,
    companyName: job.company,
    description: job.description,
    location: job.location || job.city || "",
    city: job.city,
    state: job.state,
    country: job.country || countryCode,
    employmentType: mapEmploymentType(job.job_type),
    workplaceType: mapWorkplaceType(job.workplace_type),
    salaryMin: job.salary_min,
    salaryMax: job.salary_max,
    salaryCurrency: job.salary_currency || "CAD",
    experienceLevel: mapExperienceLevel(job.experience_level),
    externalUrl: job.url,
    applicationUrl: job.apply_url,
    publishedAt: job.published_at ? new Date(job.published_at) : new Date(),
    expiresAt: job.expires_at ? new Date(job.expires_at) : undefined,
    industries: job.categories,
    skills: job.skills,
    rawData: {
      ...(job.raw ?? {}),
      sourceCountry: countryCode.toUpperCase(),
      sourcePublisherId: publisherId,
      sourceProvider: "whatjobs",
    },
    sourceCountry: countryCode.toUpperCase(),
    sourcePublisherId: publisherId,
  };
}

function mapEmploymentType(type?: string): ProviderJob["employmentType"] {
  const map: Record<string, ProviderJob["employmentType"]> = {
    "full-time": "full_time",
    "full_time": "full_time",
    "part-time": "part_time",
    "part_time": "part_time",
    contract: "contract",
    temporary: "temporary",
    internship: "internship",
    freelance: "freelance",
  };
  const key = type?.toLowerCase();
  return map[key ?? "full-time"];
}

function mapWorkplaceType(type?: string): ProviderJob["workplaceType"] {
  const map: Record<string, ProviderJob["workplaceType"]> = {
    onsite: "onsite",
    remote: "remote",
    hybrid: "hybrid",
  };
  const key = type?.toLowerCase();
  return map[key ?? "onsite"];
}

function mapExperienceLevel(level?: string): ProviderJob["experienceLevel"] {
  if (!level) return undefined;
  const map: Record<string, ProviderJob["experienceLevel"]> = {
    entry: "entry",
    junior: "junior",
    mid: "mid",
    senior: "senior",
    lead: "lead",
    executive: "executive",
  };
  return map[level.toLowerCase()];
}
