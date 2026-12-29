import { NextResponse, type NextRequest } from "next/server";
import { and, count, desc, eq, lte, sql } from "drizzle-orm";
import { getDb } from "@/src/lib/db";
import {
  companies,
  companyMemberships,
  jobs,
} from "@/src/lib/db/schema";
import { getVerifiedCompanyIds, jobBadgeCompanyId } from "@/src/lib/badges/store";
import { requireApiUser } from "@/src/lib/auth/require-api-user";
import { withCentralAuthErrors } from "@/src/lib/auth/central-auth-response";
import {
  getPageRange,
  getTotalPages,
  MAX_PAGE_NUMBER,
  MAX_PAGE_SIZE,
  parsePage,
  parsePageSize,
} from "@/src/lib/pagination";
import {
  parseJobInput,
} from "@/src/features/jobs/schemas/job-schema";
import { whatjobsClient } from "@/src/lib/integrations/whatjobs/client";
import { normalizeWhatJobsJob } from "@/src/lib/integrations/whatjobs/normalizer";
import { whatjobsConfig } from "@/src/lib/integrations/whatjobs/config";

const JOB_CREATION_ROLES = [
  "owner",
  "admin",
  "hr_manager",
  "recruiter",
] as const;

function createJobSlug(title: string) {
  const base = title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 150);

  return `${base || "job"}-${crypto.randomUUID().slice(0, 8)}`;
}

interface ProviderJobResult {
  id: string;
  slug: string;
  title: string;
  description: string;
  requirements: string | null;
  responsibilities: string | null;
  location: string | null;
  employment_type: string;
  workplace_type: string;
  created_at: Date;
  company: {
    id: string;
    name: string;
    slug: string;
    verified?: boolean;
  };
  provider_id: string | null;
  external_job_url: string | null;
  application_url: string | null;
  source_country: string | null;
  source_publisher_id: string | null;
}

function mapDbJobToProviderJobResult(
  row: {
    id: string;
    slug: string;
    title: string;
    description: string;
    requirements: string | null;
    responsibilities: string | null;
    location: string | null;
    employment_type: string;
    workplace_type: string;
    created_at: Date;
    company: { id: string; name: string; slug: string } | null;
    provider_id: string | null;
    external_job_url: string | null;
    application_url: string | null;
  },
  sourceCountry: string | null,
): ProviderJobResult {
  const company = row.company ?? { id: "", name: "Company not disclosed", slug: "company-not-disclosed" };
  return {
    ...row,
    company,
    source_country: sourceCountry,
    source_publisher_id: null,
  };
}

async function fetchWhatJobsLive(
  countryCode: string | "all",
  keyword?: string,
  location?: string,
  page: number = 1,
  limit: number = 50,
): Promise<{
  jobs: ProviderJobResult[];
  total: number;
  countryResults: Array<{
    countryCode: string;
    success: boolean;
    jobCount: number;
    error?: string;
  }>;
}> {
  const allJobs: ProviderJobResult[] = [];
  const countryResults: Array<{
    countryCode: string;
    success: boolean;
    jobCount: number;
    error?: string;
  }> = [];

  const countriesToQuery =
    countryCode === "all"
      ? whatjobsConfig.getConfiguredCountries()
      : [countryCode];

  for (const cc of countriesToQuery) {
    const publisherId = whatjobsConfig.getPublisherId(cc);
    if (!publisherId) {
      countryResults.push({
        countryCode: cc,
        success: false,
        jobCount: 0,
        error: "No publisher ID configured",
      });
      continue;
    }

    try {
      const { response } = await whatjobsClient.searchJobs(cc, {
        keyword,
        location,
        limit,
        page,
      });

      const providerJobs = (response.data ?? []).map(job => {
        const normalized = normalizeWhatJobsJob(job, cc, publisherId);
        return {
          id: `wj-${normalized.sourceCountry}-${normalized.externalId}`,
          slug: normalized.externalId,
          title: normalized.title,
          description: normalized.description,
          requirements: normalized.requirements ?? null,
          responsibilities: normalized.responsibilities ?? null,
          location: normalized.location,
          employment_type: normalized.employmentType,
          workplace_type: normalized.workplaceType,
          created_at: normalized.publishedAt,
          company: {
            id: `wj-${normalized.sourceCountry}`,
            name: normalized.companyName,
            slug: normalized.companyName
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, "-")
              .slice(0, 100),
          },
          provider_id: "whatjobs",
          external_job_url: normalized.externalUrl,
          application_url: normalized.applicationUrl ?? null,
          source_country: normalized.sourceCountry,
          source_publisher_id: normalized.sourcePublisherId,
        };
      });

      allJobs.push(...providerJobs);
      countryResults.push({
        countryCode: cc,
        success: true,
        jobCount: providerJobs.length,
      });
    } catch (error) {
      countryResults.push({
        countryCode: cc,
        success: false,
        jobCount: 0,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  return {
    jobs: allJobs,
    total: allJobs.length,
    countryResults,
  };
}

export async function GET(request: NextRequest) {
  const requestedPage =
    request.nextUrl.searchParams.get("page") ?? undefined;
  const requestedPageSize =
    request.nextUrl.searchParams.get("pageSize") ?? undefined;
  const providerFilter =
    request.nextUrl.searchParams.get("provider") ?? undefined;
  const countryFilter =
    request.nextUrl.searchParams.get("country") ?? undefined;
  const keyword =
    request.nextUrl.searchParams.get("q") ?? undefined;
  const location =
    request.nextUrl.searchParams.get("location") ?? undefined;

  if (
    (requestedPage !== undefined &&
      (!/^\d+$/.test(requestedPage) ||
        Number(requestedPage) < 1 ||
        Number(requestedPage) > MAX_PAGE_NUMBER)) ||
    (requestedPageSize !== undefined &&
      (!/^\d+$/.test(requestedPageSize) ||
        Number(requestedPageSize) < 1 ||
        Number(requestedPageSize) > MAX_PAGE_SIZE))
  ) {
    return NextResponse.json(
      {
        error: `page must be between 1 and ${MAX_PAGE_NUMBER}, and pageSize must be between 1 and ${MAX_PAGE_SIZE}`,
      },
      { status: 400 },
    );
  }

  const page = parsePage(requestedPage);
  const pageSize = parsePageSize(requestedPageSize);
  const { from } = getPageRange(page, pageSize);

  try {
    const db = getDb();
    const now = new Date();

    await db
      .update(jobs)
      .set({ status: "closed", updatedAt: now })
      .where(and(eq(jobs.status, "published"), lte(jobs.expiresAt, now)));

    const dbConditions = [eq(jobs.status, "published")];

    if (providerFilter) {
      dbConditions.push(eq(jobs.providerId, providerFilter));
    }

    if (countryFilter && countryFilter !== "all") {
      dbConditions.push(eq(jobs.countryId, countryFilter));
    }
    const [totalResult, dbJobRows] = await Promise.all([
      db
        .select({ total: count() })
        .from(jobs)
        .leftJoin(companies, eq(jobs.companyId, companies.id))
        .where(and(...dbConditions)),

      db
        .select({
          id: jobs.id,
          slug: jobs.slug,
          title: jobs.title,
          description: jobs.description,
          requirements: jobs.requirements,
          responsibilities: jobs.responsibilities,
          location: jobs.location,
          employment_type: jobs.employmentType,
          workplace_type: jobs.workplaceType,
          created_at: jobs.createdAt,
          provider_id: jobs.providerId,
          external_job_url: jobs.originalJobUrl,
          application_url: jobs.applicationUrl,
          badge_company_id: jobBadgeCompanyId,
          company: {
            id: companies.id,
            name: sql<string>`COALESCE(${jobs.companyName}, ${companies.name})`,
            slug: companies.slug,
          },
        })
        .from(jobs)
        .leftJoin(companies, eq(jobs.companyId, companies.id))
        .where(and(...dbConditions))
        .orderBy(desc(jobs.createdAt))
        .limit(pageSize)
        .offset(from),
    ]);

    const dbTotal = totalResult[0]?.total ?? 0;

    // Map DB rows to provider job result shape
    const verified = await getVerifiedCompanyIds(dbJobRows.map((row) => row.badge_company_id));
    const dbJobs: ProviderJobResult[] = dbJobRows.map(({ badge_company_id, ...row }) => {
      const job = mapDbJobToProviderJobResult(row, null);
      return { ...job, company: { ...job.company, verified: badge_company_id !== null && verified.has(badge_company_id) } };
    });

    // Fetch live WhatJobs results when country filter is applied
    let liveJobs: ProviderJobResult[] = [];
    let liveTotal = 0;
    let countryResults: Array<{
      countryCode: string;
      success: boolean;
      jobCount: number;
      error?: string;
    }> = [];

    if (countryFilter) {
      const liveResult = await fetchWhatJobsLive(
        countryFilter,
        keyword,
        location,
        page,
        pageSize,
      );
      liveJobs = liveResult.jobs;
      liveTotal = liveResult.total;
      countryResults = liveResult.countryResults;
    }

    // Merge DB jobs with live WhatJobs jobs, deduplicate by external identifier
    const seen = new Set<string>();
    const mergedJobs: ProviderJobResult[] = [];

    // Add DB jobs first
    for (const job of dbJobs) {
      const dedupeKey = job.provider_id
        ? `${job.provider_id}|${job.external_job_url ?? job.slug}`
        : `hireuo|${job.id}`;
      if (!seen.has(dedupeKey)) {
        seen.add(dedupeKey);
        mergedJobs.push(job);
      }
    }

    // Add live WhatJobs jobs
    for (const job of liveJobs) {
      const dedupeKey = `whatjobs|${job.source_country}|${job.external_job_url ?? job.slug}`;
      if (!seen.has(dedupeKey)) {
        seen.add(dedupeKey);
        mergedJobs.push(job);
      }
    }

    // Apply keyword/location filtering on merged results (for live API results that
    // may not have been filtered server-side by WhatJobs)
    const filteredJobs = mergedJobs.filter((job) => {
      if (keyword) {
        const k = keyword.toLowerCase();
        const matchesTitle = job.title.toLowerCase().includes(k);
        const matchesDesc = job.description.toLowerCase().includes(k);
        const matchesCompany = job.company.name.toLowerCase().includes(k);
        if (!matchesTitle && !matchesDesc && !matchesCompany) {
          return false;
        }
      }
      if (location) {
        const l = location.toLowerCase();
        const matchesLocation = job.location
          ?.toLowerCase()
          .includes(l);
        if (!matchesLocation) {
          return false;
        }
      }
      return true;
    });

    const total = filteredJobs.length;
    const paginatedJobs = filteredJobs.slice(from, from + pageSize);

    return NextResponse.json({
      jobs: paginatedJobs.map((job) => ({
        ...job,
        city: job.location,
        state: null,
        country: job.source_country,
      })),
      pagination: {
        page,
        pageSize,
        total,
        totalPages: getTotalPages(total, pageSize),
      },
      ...(countryFilter && {
        country: countryFilter,
        countryResults,
        liveJobs: liveTotal,
        dbJobs: dbTotal,
      }),
    });
  } catch (error) {
    console.error("Unable to fetch jobs:", error);

    return NextResponse.json(
      { error: "Unable to fetch jobs" },
      { status: 500 },
    );
  }
}

export const POST = withCentralAuthErrors(async function POST(request: NextRequest) {
  const current = await requireApiUser();

  if (!current) {
    return NextResponse.json(
      { error: "Authentication required" },
      { status: 401 },
    );
  }

  let body: Record<string, unknown>;

  try {
    const contentType = request.headers.get("content-type") ?? "";

    if (contentType.includes("application/json")) {
      const payload: unknown = await request.json();
      if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
        return NextResponse.json(
          { error: "Job details must be sent as a JSON object." },
          { status: 400 },
        );
      }
      body = Object.fromEntries(Object.entries(payload));
    } else {
      const formData = await request.formData();
      body = Object.fromEntries(formData.entries());
    }
  } catch {
    return NextResponse.json(
      { error: "Invalid request body" },
      { status: 400 },
    );
  }

  const { companyId, values, invalidFields } = parseJobInput(body);

  if (invalidFields.length) {
    return NextResponse.json(
      {
        error: `Please check these job details: ${invalidFields.join(", ")}.`,
        invalidFields,
      },
      { status: 400 },
    );
  }

  try {
    const db = getDb();

    const [membership] = await db
      .select({
        companyId: companyMemberships.companyId,
        role: companyMemberships.role,
      })
      .from(companyMemberships)
      .where(
        and(
          eq(companyMemberships.companyId, companyId),
          eq(companyMemberships.accountId, current.account.id),
          eq(companyMemberships.status, "active"),
        ),
      )
      .limit(1);

    if (
      !membership ||
      !JOB_CREATION_ROLES.includes(
        membership.role as (typeof JOB_CREATION_ROLES)[number],
      )
    ) {
      return NextResponse.json(
        { error: "You cannot create jobs for this company" },
        { status: 403 },
      );
    }

    const [job] = await db
      .insert(jobs)
      .values({
        companyId: membership.companyId,
        createdBy: current.account.id,
        updatedBy: current.account.id,
        ...values,
        slug: createJobSlug(values.title),
        status: "draft",
      })
      .returning({
        id: jobs.id,
        title: jobs.title,
        status: jobs.status,
      });

    return NextResponse.json({ job }, { status: 201 });
  } catch (error) {
    console.error("Unable to create job:", error);

    return NextResponse.json(
      { error: "Unable to create job" },
      { status: 500 },
    );
  }
});
