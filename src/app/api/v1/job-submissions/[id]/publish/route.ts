import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/src/lib/db";
import { submittedJobs, jobs, companies, accounts } from "@/src/lib/db/schema";
import { requireStaff } from "@/src/lib/auth/require-staff";
import { v4 as uuidv4 } from "uuid";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function POST(request: NextRequest, { params }: RouteParams) {
  try {
    const { staff } = await requireStaff();
    const { id } = await params;
    const body = await request.json();
    const { companyId, publishedByAccountId } = body;

    const db = getDb();

    const [submission] = await db
      .select()
      .from(submittedJobs)
      .where(eq(submittedJobs.id, id))
      .limit(1);

    if (!submission) {
      return NextResponse.json({ error: "Job submission not found" }, { status: 404 });
    }

    if (submission.status === "published" || submission.status === "archived") {
      return NextResponse.json(
        { error: `Cannot publish submission with status: ${submission.status}` },
        { status: 400 }
      );
    }

    // Validate company if provided
    let targetCompanyId = companyId;
    if (!targetCompanyId) {
      // Try to find existing company by name
      const [existingCompany] = await db
        .select({ id: companies.id })
        .from(companies)
        .where(eq(companies.name, submission.companyName))
        .limit(1);

      if (existingCompany) {
        targetCompanyId = existingCompany.id;
      } else {
        // Create a placeholder company or require explicit company selection
        return NextResponse.json(
          { error: "Company not found. Please specify a companyId or create the company first." },
          { status: 400 }
        );
      }
    }

    // Generate slug from title
    const baseSlug = submission.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "")
      .slice(0, 80);

    let slug = baseSlug;
    let slugAttempt = 0;
    while (true) {
      const [existing] = await db
        .select({ id: jobs.id })
        .from(jobs)
        .where(eq(jobs.slug, slug))
        .limit(1);
      if (!existing) break;
      slugAttempt++;
      slug = `${baseSlug}-${slugAttempt}`;
    }

    // Calculate expiration date (25 days from now)
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 25);

    // Create the job
    const [createdJob] = await db
      .insert(jobs)
      .values({
        companyId: targetCompanyId,
        title: submission.title,
        slug,
        description: submission.description,
        requirements: submission.requirements,
        responsibilities: submission.responsibilities,
        employmentType: submission.employmentType || "full_time",
        workplaceType: submission.workplaceType || "onsite",
        location: submission.location,
        countryId: submission.countryId,
        stateId: submission.stateId,
        cityId: submission.cityId,
        salaryMin: submission.salaryMin,
        salaryMax: submission.salaryMax,
        salaryCurrency: submission.salaryCurrency,
        experienceLevel: submission.experienceLevel,
        applicationUrl: submission.applicationUrl,
        originalJobUrl: submission.sourceReference,
        status: "published",
        publishedAt: new Date(),
        expiresAt,
        remoteEligibleCountries: submission.workplaceType === "remote" ? ["NG", "GB", "CA"] : [],
        createdBy: publishedByAccountId || staff.account.id,
        updatedBy: publishedByAccountId || staff.account.id,
      })
      .returning();

    // Update submission status
    await db
      .update(submittedJobs)
      .set({
        status: "published",
        publishedJobId: createdJob.id,
        reviewedBy: staff.account.id,
        reviewedAt: new Date(),
        reviewNote: `Published as job ${createdJob.id}`,
        updatedAt: new Date(),
      })
      .where(eq(submittedJobs.id, id));

    return NextResponse.json({
      job: createdJob,
      message: "Job published successfully",
    });
  } catch (error) {
    console.error("Error publishing job submission:", error);
    if (error instanceof Error && error.message.includes("Unauthorized")) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    if (error instanceof Error && error.message.includes("Forbidden")) {
      return NextResponse.json({ error: "Staff access required" }, { status: 403 });
    }
    return NextResponse.json({ error: "Failed to publish job submission" }, { status: 500 });
  }
}