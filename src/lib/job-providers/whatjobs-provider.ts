import { BaseJobProvider } from "@/src/lib/job-providers/base-provider";
import type { MappedJobData, ProviderFetchParams, ProviderJob } from "@/src/lib/job-providers/types";
import { getDb } from "@/src/lib/db";
import { jobProviders } from "@/src/lib/db/schema";
import { eq } from "drizzle-orm";
import { whatjobsClient } from "@/src/lib/integrations/whatjobs/client";
import { whatjobsConfig } from "@/src/lib/integrations/whatjobs/config";
import { normalizeWhatJobsJob } from "@/src/lib/integrations/whatjobs/normalizer";
import type { WhatJobsJob } from "@/src/lib/integrations/whatjobs/types";

const ALL_COUNTRIES = "all";
const SYNC_COUNTRY_BUDGET_MS = 5 * 60 * 1000;
const MAX_SYNC_PAGES = 100;

export class WhatJobsProvider extends BaseJobProvider {
  id = "whatjobs";
  name = "WhatJobs";
  slug = "whatjobs";
  baseUrl = "https://api.whatjobs.com";
  apiEndpoint = "/api/v1/jobs.json";
  isActive = true;
  syncFrequencyHours = 24;

  async fetchJobs(params?: ProviderFetchParams): Promise<ProviderJob[]> {
    const countryCode = params?.country ?? ALL_COUNTRIES;

    if (countryCode === ALL_COUNTRIES) {
      return this.fetchAllCountries(params);
    }

    return this.fetchCountryJobs(countryCode, params);
  }

  private async fetchCountryJobs(
    countryCode: string,
    params?: ProviderFetchParams,
  ): Promise<ProviderJob[]> {
    const allJobs: ProviderJob[] = [];
    let page = params?.page ?? 1;
    const limit = params?.limit ?? 50;
    const startedAt = Date.now();
    let lastPage = page;

    while (page <= lastPage && page <= MAX_SYNC_PAGES) {
      if (Date.now() - startedAt > SYNC_COUNTRY_BUDGET_MS) {
        console.warn(`WhatJobs sync budget exceeded for ${countryCode} at page ${page}; stopping (resumes next sync)`);
        break;
      }
      try {
        const { response, publisherId } = await whatjobsClient.searchJobs(countryCode, {
          keyword: params?.keyword,
          radius: 50,
          limit,
          page,
        });

        const providerJobs = (response.data ?? []).map(job =>
          normalizeWhatJobsJob(job, countryCode, publisherId),
        );
        allJobs.push(...providerJobs);

        lastPage = response.last_page ?? page;
        if (providerJobs.length === 0) break;
        page++;
      } catch (error) {
        console.error(`WhatJobs fetch error on page ${page} for country ${countryCode}:`, error);
        break;
      }
    }

    return allJobs;
  }

  private async fetchAllCountries(
    params?: ProviderFetchParams,
  ): Promise<ProviderJob[]> {
    const configuredCountries = whatjobsConfig.getConfiguredCountries();

    if (configuredCountries.length === 0) {
      return [];
    }

    const allJobs: ProviderJob[] = [];
    const seen = new Set<string>();

    for (const countryCode of configuredCountries) {
      try {
        const { response, publisherId } = await whatjobsClient.searchJobs(countryCode, {
          keyword: params?.keyword,
          location: params?.country,
          radius: 50,
          limit: params?.limit ?? 50,
          page: params?.page ?? 1,
        });

        const providerJobs = (response.data ?? []).map(job =>
          normalizeWhatJobsJob(job, countryCode, publisherId),
        );

        for (const job of providerJobs) {
          const dedupeKey = `${job.externalId}|${job.sourceCountry}|${job.sourcePublisherId}`;
          if (!seen.has(dedupeKey)) {
            seen.add(dedupeKey);
            allJobs.push(job);
          }
        }
      } catch (error) {
        console.error(`WhatJobs fetch error for country ${countryCode}:`, error);
        continue;
      }
    }

    return allJobs;
  }

  mapToHireuo(providerJob: ProviderJob): MappedJobData {
    const countrySlug = providerJob.country.toLowerCase().replace(/\s+/g, "-");

    return {
      title: providerJob.title,
      slug: this.generateSlug(providerJob.title),
      description: providerJob.description,
      companyName: providerJob.companyName,
      logoUrl: providerJob.rawData?.logo as string | undefined,
      responsibilities: providerJob.responsibilities,
      requirements: providerJob.requirements,
      employmentType: providerJob.employmentType,
      workplaceType: providerJob.workplaceType,
      location: providerJob.location,
      countryId: undefined,
      salaryMin: providerJob.salaryMin,
      salaryMax: providerJob.salaryMax,
      salaryCurrency: providerJob.salaryCurrency ?? "CAD",
      experienceLevel: providerJob.experienceLevel,
      openings: 1,
      applicationDeadline: providerJob.expiresAt,
      originalJobUrl: providerJob.externalUrl,
      applicationUrl: providerJob.applicationUrl,
      originalPublishedAt: providerJob.publishedAt,
      industrySlugs: providerJob.industries?.map(i => i.toLowerCase().replace(/\s+/g, "-")),
      skillSlugs: providerJob.skills?.map(s => s.toLowerCase().replace(/\s+/g, "-")),
      remoteEligibleCountries:
        providerJob.workplaceType === "remote" ? [countrySlug] : undefined,
      metaTitle: `${providerJob.title} at ${providerJob.companyName} | Hireuo`,
      metaDescription: providerJob.description.slice(0, 160),
    };
  }

  async testConnection(countryCode: string = "CA"): Promise<boolean> {
    return whatjobsClient.testConnection(countryCode);
  }

  protected async getProviderDbId(): Promise<string | null> {
    const db = getDb();
    const [row] = await db
      .select({ id: jobProviders.id })
      .from(jobProviders)
      .where(eq(jobProviders.slug, this.slug))
      .limit(1);
    return row?.id ?? null;
  }

  static fromWhatJobsJob(
    job: WhatJobsJob,
    countryCode: string,
    publisherId: string,
  ): ProviderJob {
    return normalizeWhatJobsJob(job, countryCode, publisherId);
  }

  static isAllCountries(countryCode?: string): boolean {
    return countryCode === ALL_COUNTRIES;
  }
}

export { ALL_COUNTRIES };
