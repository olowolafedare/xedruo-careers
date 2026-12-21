import { getWhatJobsConfig } from "./config";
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

  return "0.0.0.0";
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

export class WhatJobsClient {
  private getConfig() {
    const config = getWhatJobsConfig();
    if (!config) {
      throw new Error(
        "WhatJobs is not configured. Set WHATJOBS_PUBLISHER_ID in environment variables.",
      );
    }
    return config;
  }

  async searchJobs(
    params: Partial<WhatJobsSearchParams> & { headers?: Headers },
  ): Promise<WhatJobsApiResponse> {
    const config = this.getConfig();
    const requestHeaders = params.headers ?? new Headers();

    const userIp = extractVisitorIp(requestHeaders);
    const userAgent = extractUserAgent(requestHeaders);

    const queryParams = new URLSearchParams();
    queryParams.set("publisher", config.publisherId);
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
      queryParams.set("radius", String(config.defaultRadius));
    }

    if (params.limit !== undefined) {
      queryParams.set("limit", String(params.limit));
    } else {
      queryParams.set("limit", String(config.defaultLimit));
    }

    if (params.page !== undefined) {
      queryParams.set("page", String(params.page));
    }

    const url = `${config.baseUrl}${config.endpoint}?${queryParams.toString()}`;

    const response = await fetch(url, {
      headers: {
        "Accept": "application/json",
        ...(config.apiKey ? { "Authorization": `Bearer ${config.apiKey}` } : {}),
      },
      cache: "no-store",
    });

    if (!response.ok) {
      throw new Error(
        `WhatJobs API error: ${response.status} ${response.statusText}`,
      );
    }

    const data = (await response.json()) as WhatJobsApiResponse;
    return data;
  }

  buildApplyUrl(externalUrl: string): string {
    return buildTrackingUrl(externalUrl, {
      source: "hireuo",
      medium: "referral",
      campaign: "whatjobs_feed",
    });
  }

  testConnection(): Promise<boolean> {
    return this.searchJobs({
      limit: 1,
      headers: new Headers({ "User-Agent": "hireuo-connection-test" }),
    })
      .then(() => true)
      .catch(() => false);
  }
}

export const whatjobsClient = new WhatJobsClient();

export type { WhatJobsJob, WhatJobsApiResponse, WhatJobsSearchParams };
