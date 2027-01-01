import { after, NextResponse, type NextRequest } from "next/server";
import { desc, eq } from "drizzle-orm";
import { getDb } from "@/src/lib/db";
import { applications, jobs } from "@/src/lib/db/schema";
import { finishApplication } from "@/src/lib/applications/deliver";
import { submitApplication } from "@/src/lib/applications/submit";
import { requireApiUser } from "@/src/lib/auth/require-api-user";
import { withCentralAuthErrors } from "@/src/lib/auth/central-auth-response";

export const GET = withCentralAuthErrors(async function GET() {
  const current = await requireApiUser();

  if (!current) {
    return NextResponse.json(
      { error: "Authentication required" },
      { status: 401 },
      
    );
  }

  try {
    const db = getDb();

    const rows = await db
      .select({
        id: applications.id,
        job_id: applications.jobId,
        status: applications.status,
        applied_at: applications.submittedAt,
        job: {
          id: jobs.id,
          slug: jobs.slug,
          title: jobs.title,
          location: jobs.location,
          employment_type: jobs.employmentType,
          workplace_type: jobs.workplaceType,
        },
      })
      .from(applications)
      .innerJoin(jobs, eq(applications.jobId, jobs.id))
      .where(eq(applications.candidateAccountId, current.account.id))
      .orderBy(desc(applications.submittedAt));

    return NextResponse.json({
      applications: rows.map(({ job, ...application }) => ({
        ...application,
        job: {
          ...job,
          city: job.location,
          state: null,
          country: null,
        },
      })),
    });
  } catch (error) {
    console.error("Unable to fetch applications:", error);

    return NextResponse.json(
      { error: "Unable to fetch applications" },
      { status: 500 },
    );
  }
});

export const POST = withCentralAuthErrors(async function POST(request: NextRequest) {
  const current = await requireApiUser();

  if (!current) {
    return NextResponse.json(
      { error: "Authentication required" },
      { status: 401 },
    );
  }

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid request body" },
      { status: 400 },
    );
  }

  try {
    const result = await submitApplication(current.account.id, body);
    if (result.status === 201) {
      const { id } = result.body.application;
      // The applicant gets their answer now. Sending it on to the employer carries on behind it.
      after(() => finishApplication(id));
    }
    return NextResponse.json(result.body, { status: result.status });
  } catch (error) {
    console.error("Unable to submit application:", error);

    return NextResponse.json(
      { error: "We couldn't send your application. Nothing was sent, so you can try again." },
      { status: 500 },
    );
  }
});
