import { BaseJobProvider } from "./base-provider";
import { ProviderJob, ProviderFetchParams, MappedJobData } from "./types";

interface JobbermanApiResponse {
  data: JobbermanJob[];
  meta: {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
  };
}

interface JobbermanJob {
  id: string;
  title: string;
  company: { name: string };
  description: string;
  requirements?: string;
  responsibilities?: string;
  location: string;
  city?: string;
  state?: string;
  country: string;
  job_type: string;
  workplace_type: string;
  salary_min?: number;
  salary_max?: number;
  salary_currency?: string;
  experience_level?: string;
  url: string;
  apply_url?: string;
  published_at: string;
  expires_at?: string;
  categories?: string[];
  skills?: string[];
}

export class JobbermanProvider extends BaseJobProvider {
  id = "jobberman";
  name = "Jobberman";
  slug = "jobberman";
  baseUrl = "https://www.jobberman.com";
  apiEndpoint = "https://api.jobberman.com/v1/jobs";
  isActive = true;
  syncFrequencyHours = 6;

  private getAuthHeaders(): Record<string, string> {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      "Accept": "application/json",
    };
    
    if (this.authConfig?.apiKey) {
      headers["Authorization"] = `Bearer ${this.authConfig.apiKey}`;
    }
    
    return headers;
  }

  async fetchJobs(params?: ProviderFetchParams): Promise<ProviderJob[]> {
    const allJobs: ProviderJob[] = [];
    let page = params?.page || 1;
    const limit = params?.limit || 50;
    const maxPages = 10;

    while (page <= maxPages) {
      try {
        const queryParams = new URLSearchParams({
          page: page.toString(),
          per_page: limit.toString(),
        });

        if (params?.country) queryParams.set("country", params.country);
        if (params?.state) queryParams.set("state", params.state);
        if (params?.city) queryParams.set("city", params.city);
        if (params?.keyword) queryParams.set("q", params.keyword);
        if (params?.industry) queryParams.set("category", params.industry);
        if (params?.since) queryParams.set("since", params.since.toISOString());

        const response = await fetch(`${this.apiEndpoint}?${queryParams}`, {
          headers: this.getAuthHeaders(),
        });

        if (!response.ok) {
          throw new Error(`Jobberman API error: ${response.status} ${response.statusText}`);
        }

        const data: JobbermanApiResponse = await response.json();
        
        for (const job of data.data) {
          allJobs.push(this.transformJob(job));
        }

        if (page >= data.meta.last_page) break;
        page++;
        
        await new Promise(resolve => setTimeout(resolve, 100));
      } catch (error) {
        console.error(`Jobberman fetch error on page ${page}:`, error);
        break;
      }
    }

    return allJobs;
  }

  private transformJob(job: JobbermanJob): ProviderJob {
    return {
      externalId: job.id,
      title: job.title,
      companyName: job.company.name,
      description: job.description,
      requirements: job.requirements,
      responsibilities: job.responsibilities,
      location: job.location,
      city: job.city,
      state: job.state,
      country: job.country,
      employmentType: this.mapEmploymentType(job.job_type),
      workplaceType: this.mapWorkplaceType(job.workplace_type),
      salaryMin: job.salary_min,
      salaryMax: job.salary_max,
      salaryCurrency: job.salary_currency || "NGN",
      experienceLevel: this.mapExperienceLevel(job.experience_level),
      externalUrl: job.url,
      applicationUrl: job.apply_url,
      publishedAt: new Date(job.published_at),
      expiresAt: job.expires_at ? new Date(job.expires_at) : undefined,
      industries: job.categories,
      skills: job.skills,
      rawData: job as unknown as Record<string, unknown>,
    };
  }

  private mapEmploymentType(type: string): ProviderJob["employmentType"] {
    const map: Record<string, ProviderJob["employmentType"]> = {
      "full-time": "full_time",
      "part-time": "part_time",
      "contract": "contract",
      "temporary": "temporary",
      "internship": "internship",
      "freelance": "freelance",
    };
    return map[type?.toLowerCase()] || "full_time";
  }

  private mapWorkplaceType(type: string): ProviderJob["workplaceType"] {
    const map: Record<string, ProviderJob["workplaceType"]> = {
      "onsite": "onsite",
      "remote": "remote",
      "hybrid": "hybrid",
    };
    return map[type?.toLowerCase()] || "onsite";
  }

  private mapExperienceLevel(level?: string): ProviderJob["experienceLevel"] {
    if (!level) return undefined;
    const map: Record<string, ProviderJob["experienceLevel"]> = {
      "entry": "entry",
      "junior": "junior",
      "mid": "mid",
      "senior": "senior",
      "lead": "lead",
      "executive": "executive",
    };
    return map[level.toLowerCase()];
  }

  mapToHireuo(providerJob: ProviderJob): MappedJobData {
    const countrySlug = providerJob.country.toLowerCase().replace(/\s+/g, "-");
    
    return {
      title: providerJob.title,
      slug: this.generateSlug(providerJob.title),
      description: providerJob.description,
      responsibilities: providerJob.responsibilities,
      requirements: providerJob.requirements,
      employmentType: providerJob.employmentType,
      workplaceType: providerJob.workplaceType,
      location: providerJob.location,
      salaryMin: providerJob.salaryMin,
      salaryMax: providerJob.salaryMax,
      salaryCurrency: providerJob.salaryCurrency,
      experienceLevel: providerJob.experienceLevel,
      openings: 1,
      applicationDeadline: providerJob.expiresAt,
      originalJobUrl: providerJob.externalUrl,
      applicationUrl: providerJob.applicationUrl,
      originalPublishedAt: providerJob.publishedAt,
      industrySlugs: providerJob.industries?.map(i => i.toLowerCase().replace(/\s+/g, "-")),
      skillSlugs: providerJob.skills?.map(s => s.toLowerCase().replace(/\s+/g, "-")),
      remoteEligibleCountries: providerJob.workplaceType === "remote" ? [countrySlug] : undefined,
      metaTitle: `${providerJob.title} at ${providerJob.companyName} | Hireuo`,
      metaDescription: providerJob.description.slice(0, 160),
    };
  }

  async testConnection(): Promise<boolean> {
    try {
      const response = await fetch(`${this.apiEndpoint}?per_page=1`, {
        headers: this.getAuthHeaders(),
      });
      return response.ok;
    } catch {
      return false;
    }
  }
}