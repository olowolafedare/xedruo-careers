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
  const externalId = extractJobId(job.url) || job.url;
  const description = stripHtml(job.snippet || "");
  const salaryInfo = parseSalary(job.salary);
  const publishedAt = computePublishedAt(job.age_days);
  const salary = sanitizeSalary(salaryInfo);

  return {
    externalId,
    title: job.title,
    companyName: job.company,
    description,
    location: job.location || "",
    city: undefined,
    state: undefined,
    country: countryCode.toUpperCase(),
    employmentType: mapEmploymentType(job.job_type),
    workplaceType: mapWorkplaceType(job.location),
    salaryMin: salary.min,
    salaryMax: salary.max,
    salaryCurrency: salary.currency,
    experienceLevel: undefined,
    externalUrl: job.url,
    applicationUrl: job.url,
    logoUrl: job.logo || undefined,
    publishedAt,
    expiresAt: undefined,
    industries: undefined,
    skills: undefined,
    rawData: {
      ...job,
      sourceCountry: countryCode.toUpperCase(),
      sourcePublisherId: publisherId,
      sourceProvider: "whatjobs",
    },
    sourceCountry: countryCode.toUpperCase(),
    sourcePublisherId: publisherId,
  };
}

function sanitizeSalary(info: SalaryInfo): SalaryInfo {
  let { min, max, currency } = info;
  if (min !== undefined && min < 0) min = undefined;
  if (max !== undefined && max < 0) max = undefined;
  if (min !== undefined && max !== undefined && min > max) {
    const swap = min;
    min = max;
    max = swap;
  }
  if (min === 0) min = undefined;
  if (max === 0) max = undefined;
  if (min !== undefined && max !== undefined && min > max) {
    max = min;
  }
  return { min, max, currency };
}

function extractJobId(url: string): string | null {
  const match = url.match(/cpl__(\d+)__[^/?&]+/);
  if (match) return match[1];
  try {
    const u = new URL(url);
    return u.origin + u.pathname;
  } catch {
    return url.split("?")[0];
  }
}

function stripHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

interface SalaryInfo {
  min?: number;
  max?: number;
  currency?: string;
}

function parseSalary(salary?: string): SalaryInfo {
  if (!salary) return {};

  const text = salary.trim();
  if (!text || text === "0.000000 - 0.000000" || /^0(\.\d+)?\s*-\s*0(\.\d+)?$/.test(text)) {
    return {};
  }

  const currencyMatch = text.match(/\b(CAD|USD|GBP|EUR|AUD|JPY|INR|NGN|AED)\b/i);
  const currency = currencyMatch ? currencyMatch[1].toUpperCase() : undefined;

  const numberMatches = text.match(/\d[\d,]*/g);
  if (!numberMatches || numberMatches.length === 0) return { currency };

  const numbers = numberMatches
    .map((n) => Number(n.replace(/,/g, "")))
    .filter((n) => !isNaN(n));

  // Treat 0 as "unknown" and drop it so we never produce a max below min or a zero bound
  const positives = numbers.filter((n) => n > 0);
  if (positives.length === 0) return { currency };

  const min = Math.round(Math.min(...positives));
  const max = Math.round(Math.max(...positives));

  if (min === 0 && max === 0) return { currency };

  return { min, max, currency };
}

function computePublishedAt(ageDays?: number): Date {
  if (ageDays === undefined || ageDays === null || isNaN(ageDays)) {
    return new Date();
  }
  const days = Math.max(0, Math.floor(ageDays));
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000);
}

function mapEmploymentType(type?: string): ProviderJob["employmentType"] {
  const map: Record<string, ProviderJob["employmentType"]> = {
    "full-time": "full_time",
    "full time": "full_time",
    fulltime: "full_time",
    permanent: "full_time",
    "part-time": "part_time",
    "part time": "part_time",
    parttime: "part_time",
    contract: "contract",
    temporary: "temporary",
    internship: "internship",
    freelance: "freelance",
  };
  const key = (type ?? "").toLowerCase().trim();
  return map[key] ?? "full_time";
}

function mapWorkplaceType(location?: string): ProviderJob["workplaceType"] {
  const text = (location ?? "").toLowerCase();
  if (text.includes("remote") || text.includes("telework") || text.includes("work from home")) {
    return "remote";
  }
  if (text.includes("hybrid")) {
    return "hybrid";
  }
  return "onsite";
}
