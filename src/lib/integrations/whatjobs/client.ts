import { whatjobsConfig } from "./config";
import type { WhatJobsApiResponse, WhatJobsJob, WhatJobsSearchParams, WhatJobsTrackingInfo } from "./types";

function extractVisitorIp(headers: Headers): string {
  const cfConnectingIp = headers.get("CF-Connecting-IP");
  if (cfConnectingIp) {
    return cfConnectingIp;
  }

  const xForwardedFor = headers.get("X-Forwarded-For");
  if (xForwardedFor) {
    return xForwardedFor.split(",")[0].trim();
  }

  const xRealIp = headers.get("X-Real-IP");
  if (xRealIp) {
    return xRealIp;
  }

  return "203.0.113.1";
}

function extractUserAgent(headers: Headers): string | undefined {
  return headers.get("User-Agent") || undefined;
}

function buildTrackingUrl(externalUrl: string, trackingInfo: WhatJobsTrackingInfo): string {
  const url = new URL(externalUrl);
  url.searchParams.set("utm_source", trackingInfo.source);
  url.searchParams.set("utm_medium", trackingInfo.medium);
  url.searchParams.set("utm_campaign", trackingInfo.campaign);
  return url.toString();
}

export interface WhatJobsClientOptions {
  headers?: Headers;
}

export interface WhatJobsCountryResult {
  countryCode: string;
  publisherId: string | null;
  success: boolean;
  jobs: WhatJobsJob[];
  error?: string;
  durationMs: number;
}

export interface WhatJobsMultiCountryResult {
  results: WhatJobsCountryResult[];
  totalJobs: number;
  successfulCountries: number;
  failedCountries: number;
  hasErrors: boolean;
}

const CONCURRENCY_LIMIT = 5;
const REQUEST_TIMEOUT_MS = 15000;

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timeoutId: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => reject(new Error(`Request timed out after ${ms}ms`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timeoutId));
}

export class WhatJobsClient {
  async searchJobs(
    countryCode: string,
    params: Partial<WhatJobsSearchParams> & { headers?: Headers },
  ): Promise<{ response: WhatJobsApiResponse; publisherId: string }> {
    const publisherId = whatjobsConfig.getPublisherId(countryCode);

    if (!publisherId) {
      throw new Error(
        `WhatJobs is not configured for country "${countryCode}". No publisher ID is set for this country.`,
      );
    }

    const requestHeaders = params.headers ?? new Headers();

    const userIp = extractVisitorIp(requestHeaders);
    const userAgent = extractUserAgent(requestHeaders);

    const queryParams = new URLSearchParams();
    queryParams.set("publisher", publisherId);
    queryParams.set("user_ip", userIp);

    if (userAgent) {
      queryParams.set("user_agent", userAgent);
    }

    if (params.keyword) {
      queryParams.set("keyword", params.keyword);
    }

    if (params.location) {
      queryParams.set("location", params.location);
    }

    if (params.radius !== undefined) {
      queryParams.set("radius", String(params.radius));
    } else {
      queryParams.set("radius", String(whatjobsConfig.getDefaultRadius()));
    }

    if (params.limit !== undefined) {
      queryParams.set("limit", String(params.limit));
    } else {
      queryParams.set("limit", String(whatjobsConfig.getDefaultLimit()));
    }

    if (params.page !== undefined) {
      queryParams.set("page", String(params.page));
    }

    const url = `${whatjobsConfig.getBaseUrl()}${whatjobsConfig.getEndpoint()}?${queryParams.toString()}`;

    const response = await withTimeout(
      fetch(url, {
        headers: {
          "Accept": "application/json",
          ...(whatjobsConfig.getApiKey() ? { "Authorization": `Bearer ${whatjobsConfig.getApiKey()}` } : {}),
        },
        cache: "no-store",
      }),
      REQUEST_TIMEOUT_MS,
    );

    if (!response.ok) {
      throw new Error(
        `WhatJobs API error: ${response.status} ${response.statusText}`,
      );
    }

    const data = (await response.json()) as WhatJobsApiResponse;
    return { response: data, publisherId };
  }

  async searchAllCountries(
    params: Partial<WhatJobsSearchParams> & { headers?: Headers },
  ): Promise<WhatJobsMultiCountryResult> {
    const configuredCountries = whatjobsConfig.getConfiguredCountries();

    if (configuredCountries.length === 0) {
      return {
        results: [],
        totalJobs: 0,
        successfulCountries: 0,
        failedCountries: 0,
        hasErrors: false,
      };
    }

    const results: WhatJobsCountryResult[] = [];
    let totalJobs = 0;
    let successfulCountries = 0;
    let failedCountries = 0;
    let hasErrors = false;

    // Process countries in batches of CONCURRENCY_LIMIT
    for (let i = 0; i < configuredCountries.length; i += CONCURRENCY_LIMIT) {
      const batch = configuredCountries.slice(i, i + CONCURRENCY_LIMIT);

      const batchResults = await Promise.all(
        batch.map(async (countryCode) => {
          const startTime = Date.now();
          try {
            const { response, publisherId } = await this.searchJobs(countryCode, params);
            const jobs = response.data ?? [];
            return {
              countryCode,
              publisherId,
              success: true,
              jobs,
              error: undefined,
              durationMs: Date.now() - startTime,
            };
          } catch (error) {
            hasErrors = true;
            return {
              countryCode,
              publisherId: whatjobsConfig.getPublisherId(countryCode) ?? null,
              success: false,
              jobs: [],
              error: error instanceof Error ? error.message : String(error),
              durationMs: Date.now() - startTime,
            };
          }
        }),
      );

      for (const result of batchResults) {
        results.push(result);
        totalJobs += result.jobs.length;
        if (result.success) {
          successfulCountries++;
        } else {
          failedCountries++;
        }
      }
    }

    return {
      results,
      totalJobs,
      successfulCountries,
      failedCountries,
      hasErrors,
    };
  }

  buildApplyUrl(externalUrl: string): string {
    return buildTrackingUrl(externalUrl, {
      source: "hireuo",
      medium: "referral",
      campaign: "whatjobs_feed",
    });
  }

  testConnection(countryCode: string): Promise<boolean> {
    return this.searchJobs(countryCode, {
      limit: 1,
      headers: new Headers({ "User-Agent": "hireuo-connection-test" }),
    })
      .then(() => true)
      .catch(() => false);
  }
}

export const whatjobsClient = new WhatJobsClient();

export type { WhatJobsJob, WhatJobsApiResponse, WhatJobsSearchParams };
