import { NextResponse, type NextRequest } from "next/server";
import { and, count, desc, eq, ilike, lte, or, sql } from "drizzle-orm";
import { getDb } from "@/src/lib/db";
import {
  companies,
  companyMemberships,
  jobProviderMappings,
  jobs,
} from "@/src/lib/db/schema";
import { getVerifiedCompanyIds, jobBadgeCompanyId } from "@/src/lib/badges/store";
import { placeFilter } from "@/src/lib/seo/job-pages";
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

    const conditions = [eq(jobs.status, "published")];
    const contains = (value: string) => `%${value.replace(/[\\%_]/g, "\\$&")}%`;

    if (providerFilter) conditions.push(sql`${jobs.providerId}::text = ${providerFilter}`);
    if (countryFilter && countryFilter !== "all") conditions.push(await placeFilter(countryFilter));
    if (keyword) {
      conditions.push(or(
        ilike(jobs.title, contains(keyword)),
        ilike(jobs.description, contains(keyword)),
        ilike(jobs.companyName, contains(keyword)),
        ilike(companies.name, contains(keyword)),
      )!);
    }
    if (location) conditions.push(ilike(jobs.location, contains(location)));

    const joinMapping = and(
      eq(jobProviderMappings.providerId, jobs.providerId),
      eq(jobProviderMappings.externalJobId, jobs.externalJobId),
    );
    const [[totalRow], rows] = await Promise.all([
      db
        .select({ total: count() })
        .from(jobs)
        .leftJoin(companies, eq(jobs.companyId, companies.id))
        .leftJoin(jobProviderMappings, joinMapping)
        .where(and(...conditions)),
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
          source_country: sql<string | null>`${jobProviderMappings.rawPayload}->>'sourceCountry'`,
          badge_company_id: jobBadgeCompanyId,
          company: {
            id: companies.id,
            name: sql<string>`COALESCE(${jobs.companyName}, ${companies.name})`,
            slug: companies.slug,
          },
        })
        .from(jobs)
        .leftJoin(companies, eq(jobs.companyId, companies.id))
        .leftJoin(jobProviderMappings, joinMapping)
        .where(and(...conditions))
        .orderBy(desc(jobs.createdAt), jobs.id)
        .limit(pageSize)
        .offset(from),
    ]);

    const total = totalRow?.total ?? 0;
    const verified = await getVerifiedCompanyIds(rows.map((row) => row.badge_company_id));

    return NextResponse.json({
      jobs: rows.map(({ badge_company_id, company, ...job }) => ({
        ...job,
        company: {
          ...(company ?? { id: "", name: "Company not disclosed", slug: "company-not-disclosed" }),
          verified: badge_company_id !== null && verified.has(badge_company_id),
        },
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
