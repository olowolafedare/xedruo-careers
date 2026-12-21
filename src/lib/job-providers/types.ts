export interface ProviderJob {
  externalId: string;
  title: string;
  companyName: string;
  description: string;
  requirements?: string;
  responsibilities?: string;
  location: string;
  city?: string;
  state?: string;
  country: string;
  employmentType: "full_time" | "part_time" | "contract" | "temporary" | "internship" | "freelance";
  workplaceType: "onsite" | "remote" | "hybrid";
  salaryMin?: number;
  salaryMax?: number;
  salaryCurrency?: string;
  experienceLevel?: "entry" | "junior" | "mid" | "senior" | "lead" | "executive";
  externalUrl: string;
  applicationUrl?: string;
  logoUrl?: string;
  publishedAt: Date;
  expiresAt?: Date;
  industries?: string[];
  professions?: string[];
  skills?: string[];
  rawData: Record<string, unknown>;
}

export interface ProviderSyncResult {
  success: boolean;
  jobsProcessed: number;
  jobsCreated: number;
  jobsUpdated: number;
  jobsDeleted: number;
  errors: string[];
  durationMs: number;
}

export interface JobProvider {
  id: string;
  name: string;
  slug: string;
  baseUrl?: string;
  apiEndpoint?: string;
  authConfig?: Record<string, unknown>;
  isActive: boolean;
  syncFrequencyHours: number;
  
  fetchJobs(params?: ProviderFetchParams): Promise<ProviderJob[]>;
  mapToHireuo(providerJob: ProviderJob): MappedJobData;
  testConnection(): Promise<boolean>;
}

export interface ProviderFetchParams {
  country?: string;
  state?: string;
  city?: string;
  keyword?: string;
  industry?: string;
  page?: number;
  limit?: number;
  since?: Date;
}

export interface MappedJobData {
  title: string;
  slug: string;
  description: string;
  companyName?: string;
  logoUrl?: string;
  responsibilities?: string;
  requirements?: string;
  employmentType: "full_time" | "part_time" | "contract" | "temporary" | "internship" | "freelance";
  workplaceType: "onsite" | "remote" | "hybrid";
  location?: string;
  countryId?: string;
  stateId?: string;
  cityId?: string;
  salaryMin?: number;
  salaryMax?: number;
  salaryCurrency?: string;
  experienceLevel?: "entry" | "junior" | "mid" | "senior" | "lead" | "executive";
  openings: number;
  applicationDeadline?: Date;
  originalJobUrl: string;
  applicationUrl?: string;
  originalPublishedAt: Date;
  industrySlugs?: string[];
  professionSlugs?: string[];
  skillSlugs?: string[];
  remoteEligibleCountries?: string[];
  metaTitle?: string;
  metaDescription?: string;
  industryIds?: string[];
  professionIds?: string[];
  skillIds?: string[];
}