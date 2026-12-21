import { z } from "zod";

const whatjobsConfigSchema = z.object({
  publisherId: z.string().min(1, "WHATJOBS_PUBLISHER_ID is required"),
  apiKey: z.string().optional(),
  baseUrl: z.string().url().default("https://api.whatjobs.com"),
  endpoint: z.string().default("/api/v1/jobs.json"),
  country: z.string().default("CA"),
  locale: z.string().default("en-ca"),
  defaultRadius: z.coerce.number().min(0).max(100).default(50),
  defaultLimit: z.coerce.number().min(1).max(50).default(50),
});

export type WhatJobsConfig = z.infer<typeof whatjobsConfigSchema>;

let cachedConfig: WhatJobsConfig | null = null;

export function loadWhatJobsConfig(): WhatJobsConfig {
  if (cachedConfig) return cachedConfig;

  const raw = {
    publisherId: process.env.WHATJOBS_PUBLISHER_ID,
    apiKey: process.env.WHATJOBS_API_KEY,
    baseUrl: process.env.WHATJOBS_BASE_URL ?? undefined,
    endpoint: process.env.WHATJOBS_ENDPOINT ?? undefined,
    country: process.env.WHATJOBS_COUNTRY ?? undefined,
    locale: process.env.WHATJOBS_LOCALE ?? undefined,
    defaultRadius: process.env.WHATJOBS_DEFAULT_RADIUS ?? undefined,
    defaultLimit: process.env.WHATJOBS_DEFAULT_LIMIT ?? undefined,
  };

  cachedConfig = whatjobsConfigSchema.parse(raw);
  return cachedConfig;
}

export function getWhatJobsConfig(): WhatJobsConfig | null {
  try {
    return loadWhatJobsConfig();
  } catch {
    return null;
  }
}

export const WHATJOBS_TRACKING_PARAMS = {
  utm_source: "hireuo",
  utm_medium: "referral",
  utm_campaign: "whatjobs_feed",
} as const;
