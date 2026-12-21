import { NextResponse, type NextRequest } from "next/server";
import { and, count, desc, eq, lte } from "drizzle-orm";
import { getDb } from "@/src/lib/db";
import {
  companies,
  companyMemberships,
  jobs,
} from "@/src/lib/db/schema";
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
  createJobSlug,
  jobCreationRoles,
  parseJobInput,
} from "@/src/features/jobs/schemas/job-schema";

export async function GET(request: NextRequest) {
  const requestedPage =
    request.nextUrl.searchParams.get("page") ?? undefined;
  const requestedPageSize =
    request.nextUrl.searchParams.get("pageSize") ?? undefined;
  const providerFilter = request.nextUrl.searchParams.get("provider") ?? undefined;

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

    // Close expired published vacancies whenever the public jobs API is queried.
    await db
      .update(jobs)
      .set({ status: "closed", updatedAt: now })
      .where(and(eq(jobs.status, "published"), lte(jobs.expiresAt, now)));

    const jobConditions = [eq(jobs.status, "published")];

    if (providerFilter) {
      jobConditions.push(eq(jobs.providerId, providerFilter));
    }

    const [totalResult, jobRows] = await Promise.all([
      db
        .select({ total: count() })
        .from(jobs)
        .where(and(...jobConditions)),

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
          company: {
            id: companies.id,
            name: companies.name,
            slug: companies.slug,
          },
        })
        .from(jobs)
        .innerJoin(companies, eq(jobs.companyId, companies.id))
        .where(and(...jobConditions))
        .orderBy(desc(jobs.createdAt))
        .limit(pageSize)
        .offset(from),
    ]);

    const total = totalResult[0]?.total ?? 0;

    return NextResponse.json({
      jobs: jobRows.map((job) => ({
        ...job,
        city: job.location,
        state: null,
        country: null,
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
      !jobCreationRoles.includes(
        membership.role as (typeof jobCreationRoles)[number],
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
