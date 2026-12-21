import { JobProvider, ProviderJob, ProviderFetchParams, ProviderSyncResult, MappedJobData } from "./types";
import { getDb } from "@/src/lib/db";
import { 
  jobs, 
  jobProviders, 
  jobProviderMappings, 
  countries, 
  states, 
  cities, 
  industries, 
  professions, 
  skills,
  jobIndustryAssignments,
  jobProfessionAssignments,
  jobSkills,
  companies,
  accounts
} from "@/src/lib/db/schema";
import { eq, and, inArray } from "drizzle-orm";
import { randomUUID } from "crypto";

export abstract class BaseJobProvider implements JobProvider {
  abstract id: string;
  abstract name: string;
  abstract slug: string;
  baseUrl?: string;
  apiEndpoint?: string;
  authConfig?: Record<string, unknown>;
  isActive = true;
  syncFrequencyHours = 24;

  abstract fetchJobs(params?: ProviderFetchParams): Promise<ProviderJob[]>;
  abstract mapToHireuo(providerJob: ProviderJob): MappedJobData;
  abstract testConnection(): Promise<boolean>;

  protected generateSlug(title: string): string {
    const base = title
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 150);
    return `${base || "job"}-${randomUUID().slice(0, 8)}`;
  }

  /**
   * Returns the database UUID for this provider. Subclasses can override
   * to look up the UUID by slug from the jobProviders table. Defaults to
   * this.id (the slug string), which works only if the provider row's id
   * happens to equal the slug.
   */
  protected async getProviderDbId(): Promise<string | null> {
    return this.id;
  }

  protected async resolveLocationIds(mapped: MappedJobData): Promise<MappedJobData> {
    const db = getDb();
    
    if (mapped.countryId) return mapped;

    if (mapped.countryId === undefined && mapped.location) {
      const countryResult = await db
        .select({ id: countries.id })
        .from(countries)
        .where(eq(countries.slug, mapped.location.toLowerCase().replace(/\s+/g, "-")))
        .limit(1);
      
      if (countryResult.length > 0) {
        return { ...mapped, countryId: countryResult[0].id };
      }
    }

    return mapped;
  }

  protected async resolveIndustryIds(industrySlugs: string[]): Promise<string[]> {
    if (!industrySlugs || industrySlugs.length === 0) return [];
    
    const db = getDb();
    const result = await db
      .select({ id: industries.id, slug: industries.slug })
      .from(industries)
      .where(inArray(industries.slug, industrySlugs));
    
    return result.map(r => r.id);
  }

  protected async resolveProfessionIds(professionSlugs: string[]): Promise<string[]> {
    if (!professionSlugs || professionSlugs.length === 0) return [];
    
    const db = getDb();
    const result = await db
      .select({ id: professions.id, slug: professions.slug })
      .from(professions)
      .where(inArray(professions.slug, professionSlugs));
    
    return result.map(r => r.id);
  }

  protected async resolveSkillIds(skillSlugs: string[]): Promise<string[]> {
    if (!skillSlugs || skillSlugs.length === 0) return [];
    
    const db = getDb();
    const result = await db
      .select({ id: skills.id, slug: skills.slug })
      .from(skills)
      .where(inArray(skills.slug, skillSlugs));
    
    return result.map(r => r.id);
  }

  async sync(params?: ProviderFetchParams): Promise<ProviderSyncResult> {
    const startTime = Date.now();
    const result: ProviderSyncResult = {
      success: false,
      jobsProcessed: 0,
      jobsCreated: 0,
      jobsUpdated: 0,
      jobsDeleted: 0,
      errors: [],
      durationMs: 0,
    };

    try {
      const db = getDb();
      const providerDbId = await this.getProviderDbId();
      if (!providerDbId) {
        throw new Error(`Provider ${this.slug} has no database ID`);
      }
      const providerJobs = await this.fetchJobs(params);
      result.jobsProcessed = providerJobs.length;

      for (const providerJob of providerJobs) {
        try {
          const mapped = this.mapToHireuo(providerJob);
          const resolved = await this.resolveLocationIds(mapped);
          
          const industryIds = await this.resolveIndustryIds(mapped.industrySlugs || []);
          const professionIds = await this.resolveProfessionIds(mapped.professionSlugs || []);
          const skillIds = await this.resolveSkillIds(mapped.skillSlugs || []);

          const existingMapping = await db
            .select()
            .from(jobProviderMappings)
            .where(
              and(
                eq(jobProviderMappings.providerId, providerDbId),
                eq(jobProviderMappings.externalJobId, providerJob.externalId)
              )
            )
            .limit(1);

          if (existingMapping.length > 0) {
            const mapping = existingMapping[0];
            if (mapping.hireuoJobId) {
              const { industryIds: _, professionIds: __, skillIds: ___, ...jobData } = resolved;
              await db
                .update(jobs)
                .set({
                  ...jobData,
                  updatedAt: new Date(),
                  lastSyncedAt: new Date(),
                })
                .where(eq(jobs.id, mapping.hireuoJobId));

              await this.syncJobRelations(mapping.hireuoJobId, industryIds, professionIds, skillIds);
              result.jobsUpdated++;
            }
          } else {
            const { industryIds: _, professionIds: __, skillIds: ___, ...jobData } = resolved;
            

            let systemCompanyId: string;
            const [systemCompany] = await db
              .select({ id: companies.id })
              .from(companies)
              .where(eq(companies.slug, "hireuo-system"))
              .limit(1);
            
            if (systemCompany) {
              systemCompanyId = systemCompany.id;
            } else {

              const [anyCompany] = await db
                .select({ id: companies.id })
                .from(companies)
                .limit(1);
              
              if (!anyCompany) {
                throw new Error("No company available for external job import");
              }
              systemCompanyId = anyCompany.id;
            }

            const [systemAccount] = await db
              .select({ id: accounts.id })
              .from(accounts)
              .limit(1);
            
            if (!systemAccount) {
              throw new Error("No account available for external job import");
            }

            const [newJob] = await db
              .insert(jobs)
              .values({
                ...jobData,
                companyId: systemCompanyId,
                createdBy: systemAccount.id,
                providerId: providerDbId,
                externalJobId: providerJob.externalId,
                status: "published",
                publishedAt: new Date(),
              })
              .returning({ id: jobs.id });

            await db.insert(jobProviderMappings).values({
              providerId: providerDbId,
              externalJobId: providerJob.externalId,
              externalJobUrl: providerJob.externalUrl,
              applicationUrl: providerJob.applicationUrl,
              hireuoJobId: newJob.id,
              rawPayload: providerJob.rawData,
              syncStatus: "synced",
              lastSyncedAt: new Date(),
            });

            await this.syncJobRelations(newJob.id, industryIds, professionIds, skillIds);
            result.jobsCreated++;
          }
        } catch (jobError) {
          result.errors.push(`Job ${providerJob.externalId}: ${jobError instanceof Error ? jobError.message : String(jobError)}`);
        }
      }

      await db
        .update(jobProviders)
        .set({ lastSyncedAt: new Date(), updatedAt: new Date() })
        .where(eq(jobProviders.id, providerDbId));

      result.success = result.errors.length === 0;
    } catch (error) {
      result.errors.push(`Sync failed: ${error instanceof Error ? error.message : String(error)}`);
    }

    result.durationMs = Date.now() - startTime;
    return result;
  }

  private async syncJobRelations(
    jobId: string,
    industryIds: string[],
    professionIds: string[],
    skillIds: string[]
  ) {
    const db = getDb();

    if (industryIds.length > 0) {
      await db.delete(jobIndustryAssignments).where(eq(jobIndustryAssignments.jobId, jobId));
      await db.insert(jobIndustryAssignments).values(
        industryIds.map(industryId => ({ jobId, industryId }))
      );
    }

    if (professionIds.length > 0) {
      await db.delete(jobProfessionAssignments).where(eq(jobProfessionAssignments.jobId, jobId));
      await db.insert(jobProfessionAssignments).values(
        professionIds.map(professionId => ({ jobId, professionId }))
      );
    }

    if (skillIds.length > 0) {
      await db.delete(jobSkills).where(eq(jobSkills.jobId, jobId));
      await db.insert(jobSkills).values(
        skillIds.map(skillId => ({ jobId, skillId, isRequired: false }))
      );
    }
  }
}