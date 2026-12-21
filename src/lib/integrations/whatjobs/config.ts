import { z } from "zod";

export type CountryCode = string;

const countryPublisherSchema = z.record(z.string(), z.string().min(1, "Publisher ID must not be empty"));

export interface WhatJobsCountryConfig {
  countryCode: CountryCode;
  publisherId: string | null;
  isConfigured: boolean;
  isEnabled: boolean;
}

interface WhatJobsConfigOptions {
  baseUrl?: string;
  endpoint?: string;
  defaultRadius?: number;
  defaultLimit?: number;
}

export class WhatJobsConfig {
  private readonly baseUrl: string;
  private readonly endpoint: string;
  private readonly defaultRadius: number;
  private readonly defaultLimit: number;
  private readonly publisherIds: Map<CountryCode, string>;
  private readonly apiKey: string | undefined;

  constructor(opts: WhatJobsConfigOptions = {}) {
    this.baseUrl = opts.baseUrl ?? process.env.WHATJOBS_BASE_URL ?? "https://api.whatjobs.com";
    this.endpoint = opts.endpoint ?? process.env.WHATJOBS_ENDPOINT ?? "/api/v1/jobs.json";
    this.defaultRadius = opts.defaultRadius ?? Number(process.env.WHATJOBS_DEFAULT_RADIUS ?? 50);
    this.defaultLimit = opts.defaultLimit ?? Number(process.env.WHATJOBS_DEFAULT_LIMIT ?? 50);
    this.apiKey = process.env.WHATJOBS_API_KEY;
    this.publisherIds = this.loadPublisherIds();
  }

  private loadPublisherIds(): Map<CountryCode, string> {
    const map = new Map<CountryCode, string>();
    const raw: Record<string, string | undefined> = {};

    for (const [key, value] of Object.entries(process.env)) {
      const match = key.match(/^WHATJOBS_PUBLISHER_ID_([A-Z]{2})$/);
      if (match) {
        raw[match[1]] = value;
      }
    }

    const parsed = countryPublisherSchema.safeParse(raw);
    if (!parsed.success) {
      return map;
    }

    for (const [countryCode, publisherId] of Object.entries(parsed.data)) {
      map.set(countryCode.toUpperCase(), publisherId);
    }

    return map;
  }

  getPublisherId(countryCode: CountryCode): string | null {
    return this.publisherIds.get(countryCode.toUpperCase()) ?? null;
  }

  isConfigured(countryCode: CountryCode): boolean {
    return this.publisherIds.has(countryCode.toUpperCase());
  }

  getConfiguredCountries(): CountryCode[] {
    return Array.from(this.publisherIds.keys());
  }

  getBaseUrl(): string {
    return this.baseUrl;
  }

  getEndpoint(): string {
    return this.endpoint;
  }

  getDefaultRadius(): number {
    return this.defaultRadius;
  }

  getDefaultLimit(): number {
    return this.defaultLimit;
  }

  getApiKey(): string | undefined {
    return this.apiKey;
  }

  getCountryConfig(countryCode: CountryCode): WhatJobsCountryConfig {
    const publisherId = this.getPublisherId(countryCode);
    return {
      countryCode: countryCode.toUpperCase(),
      publisherId,
      isConfigured: !!publisherId,
      isEnabled: !!publisherId,
    };
  }

  getAllCountryConfigs(): WhatJobsCountryConfig[] {
    return this.getConfiguredCountries().map(cc => this.getCountryConfig(cc));
  }
}

export const whatjobsConfig = new WhatJobsConfig();

export const WHATJOBS_TRACKING_PARAMS = {
  utm_source: "hireuo",
  utm_medium: "referral",
  utm_campaign: "whatjobs_feed",
} as const;

export type { WhatJobsConfigOptions };
