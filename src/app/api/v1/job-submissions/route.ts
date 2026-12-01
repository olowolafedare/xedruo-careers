import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, ilike, or } from "drizzle-orm";
import { getDb } from "@/src/lib/db";
import {
  submittedJobs,
  jobSubmissionStatusEnum,
  jobSubmissionSourceEnum,
  countries,
  states,
  cities,
} from "@/src/lib/db/schema";
import { requireUser } from "@/src/lib/auth/require-user";
import { requireStaff } from "@/src/lib/auth/require-staff";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const page = Math.max(1, parseInt(searchParams.get("page") || "1"));
    const limit = Math.min(50, Math.max(1, parseInt(searchParams.get("limit") || "20")));
    const status = searchParams.get("status");
    const source = searchParams.get("source");
    const search = searchParams.get("search");
    const offset = (page - 1) * limit;

    const db = getDb();

    const conditions = [];
    if (status) conditions.push(eq(submittedJobs.status, status as typeof jobSubmissionStatusEnum.enumValues[number]));
    if (source) conditions.push(eq(submittedJobs.source, source as typeof jobSubmissionSourceEnum.enumValues[number]));
    if (search) {
      conditions.push(
        or(
          ilike(submittedJobs.title, `%${search}%`),
          ilike(submittedJobs.companyName, `%${search}%`),
          ilike(submittedJobs.location, `%${search}%`),
        )!
      );
    }

    const [totalRow] = await db
      .select({ total: db.$count(submittedJobs, and(...conditions)) })
      .from(submittedJobs);
    const total = totalRow?.total ?? 0;

    const results = await db
      .select({
        id: submittedJobs.id,
        source: submittedJobs.source,
        sourceReference: submittedJobs.sourceReference,
        title: submittedJobs.title,
        companyName: submittedJobs.companyName,
        companyWebsite: submittedJobs.companyWebsite,
        companyEmail: submittedJobs.companyEmail,
        companyPhone: submittedJobs.companyPhone,
        description: submittedJobs.description,
        requirements: submittedJobs.requirements,
        responsibilities: submittedJobs.responsibilities,
        location: submittedJobs.location,
        countryId: submittedJobs.countryId,
        stateId: submittedJobs.stateId,
        cityId: submittedJobs.cityId,
        employmentType: submittedJobs.employmentType,
        workplaceType: submittedJobs.workplaceType,
        salaryMin: submittedJobs.salaryMin,
        salaryMax: submittedJobs.salaryMax,
        salaryCurrency: submittedJobs.salaryCurrency,
        experienceLevel: submittedJobs.experienceLevel,
        applicationUrl: submittedJobs.applicationUrl,
        applicationEmail: submittedJobs.applicationEmail,
        contactName: submittedJobs.contactName,
        contactEmail: submittedJobs.contactEmail,
        contactPhone: submittedJobs.contactPhone,
        submittedByAccountId: submittedJobs.submittedByAccountId,
        rawMessage: submittedJobs.rawMessage,
        status: submittedJobs.status,
        reviewedBy: submittedJobs.reviewedBy,
        reviewedAt: submittedJobs.reviewedAt,
        reviewNote: submittedJobs.reviewNote,
        publishedJobId: submittedJobs.publishedJobId,
        createdAt: submittedJobs.createdAt,
        updatedAt: submittedJobs.updatedAt,
      })
      .from(submittedJobs)
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(submittedJobs.createdAt))
      .limit(limit)
      .offset(offset);

    // Fetch related country/state/city names
    const countryIds = [...new Set(results.map((r) => r.countryId).filter(Boolean))];
    const stateIds = [...new Set(results.map((r) => r.stateId).filter(Boolean))];
    const cityIds = [...new Set(results.map((r) => r.cityId).filter(Boolean))];

    const [countryMap, stateMap, cityMap] = await Promise.all([
      countryIds.length
        ? db.select({ id: countries.id, name: countries.name, code: countries.code }).from(countries).where(inArray(countries.id, countryIds))
        : [],
      stateIds.length
        ? db.select({ id: states.id, name: states.name }).from(states).where(inArray(states.id, stateIds))
        : [],
      cityIds.length
        ? db.select({ id: cities.id, name: cities.name }).from(cities).where(inArray(cities.id, cityIds))
        : [],
    ]);

    const countryLookup = new Map(countryMap.map((c) => [c.id, c]));
    const stateLookup = new Map(stateMap.map((s) => [s.id, s]));
    const cityLookup = new Map(cityMap.map((c) => [c.id, c]));

    const submissions = results.map((r) => ({
      ...r,
      country: r.countryId ? countryLookup.get(r.countryId) : null,
      state: r.stateId ? stateLookup.get(r.stateId) : null,
      city: r.cityId ? cityLookup.get(r.cityId) : null,
    }));

    return NextResponse.json({
      submissions,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error("Error fetching job submissions:", error);
    return NextResponse.json({ error: "Failed to fetch job submissions" }, { status: 500 });
  }
}

function inArray<T>(column: any, values: T[]) {
  if (values.length === 0) return undefined;
  return column.in(values);
}

export async function POST(request: NextRequest) {
  try {
    const { account } = await requireUser();
    const body = await request.json();

    const {
      source = "web_form",
      sourceReference,
      title,
      companyName,
      companyWebsite,
      companyEmail,
      companyPhone,
      description,
      requirements,
      responsibilities,
      location,
      countryId,
      stateId,
      cityId,
      employmentType,
      workplaceType,
      salaryMin,
      salaryMax,
      salaryCurrency,
      experienceLevel,
      applicationUrl,
      applicationEmail,
      contactName,
      contactEmail,
      contactPhone,
      rawMessage,
    } = body;

    // Validate required fields
    if (!title || !companyName || !description) {
      return NextResponse.json(
        { error: "Title, company name, and description are required" },
        { status: 400 }
      );
    }

    // Validate source
    const validSources = jobSubmissionSourceEnum.enumValues;
    if (!validSources.includes(source)) {
      return NextResponse.json({ error: "Invalid source" }, { status: 400 });
    }

    const db = getDb();

    const [submission] = await db
      .insert(submittedJobs)
      .values({
        source,
        sourceReference,
        title: title.trim(),
        companyName: companyName.trim(),
        companyWebsite: companyWebsite?.trim() || null,
        companyEmail: companyEmail?.trim() || null,
        companyPhone: companyPhone?.trim() || null,
        description: description.trim(),
        requirements: requirements?.trim() || null,
        responsibilities: responsibilities?.trim() || null,
        location: location?.trim() || null,
        countryId: countryId || null,
        stateId: stateId || null,
        cityId: cityId || null,
        employmentType: employmentType || null,
        workplaceType: workplaceType || null,
        salaryMin: salaryMin ? parseInt(salaryMin) : null,
        salaryMax: salaryMax ? parseInt(salaryMax) : null,
        salaryCurrency: salaryCurrency || null,
        experienceLevel: experienceLevel || null,
        applicationUrl: applicationUrl?.trim() || null,
        applicationEmail: applicationEmail?.trim() || null,
        contactName: contactName?.trim() || null,
        contactEmail: contactEmail?.trim() || null,
        contactPhone: contactPhone?.trim() || null,
        submittedByAccountId: account.id,
        rawMessage: rawMessage?.trim() || null,
        status: "pending",
      })
      .returning();

    return NextResponse.json({ submission }, { status: 201 });
  } catch (error) {
    console.error("Error creating job submission:", error);
    if (error instanceof Error && error.message.includes("Unauthorized")) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    return NextResponse.json({ error: "Failed to create job submission" }, { status: 500 });
  }
}