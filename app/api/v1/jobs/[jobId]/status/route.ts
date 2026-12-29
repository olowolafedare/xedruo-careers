import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";

import { getDb } from "@/src/lib/db";
import {
  companyMemberships,
  jobs,
} from "@/src/lib/db/schema";
import { requireApiUser } from "@/src/lib/auth/require-api-user";
import { CentralAuthError } from "@/src/lib/auth/central-auth";
import { withCentralAuthErrors } from "@/src/lib/auth/central-auth-response";
import { checkJobPublishing } from "@/src/lib/admin/job-gate";
import {
  missingForPublishing,
  publicationDates,
} from "@/src/features/jobs/schemas/job-schema";

const allowedStatuses = [
  "draft",
  "pending_review",
  "published",
  "paused",
  "closed",
  "archived",
] as const;

type JobStatus = (typeof allowedStatuses)[number];

export const PATCH = withCentralAuthErrors(async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ jobId: string }> },
) {
  try {
    const auth = await requireApiUser();

    if (!auth) {
      return NextResponse.json(
        { error: "Authentication required" },
        { status: 401 },
      );
    }

    const { jobId } = await params;
    const body = await request.json();
    const nextStatus = body.status;

    if (
      typeof nextStatus !== "string" ||
      !allowedStatuses.includes(nextStatus as JobStatus)
    ) {
      return NextResponse.json(
        { error: "Invalid job status" },
        { status: 400 },
      );
    }

    const db = getDb();

    const [job] = await db
      .select({
        id: jobs.id,
        companyId: jobs.companyId,
        title: jobs.title,
        description: jobs.description,
      })
      .from(jobs)
      .where(eq(jobs.id, jobId))
      .limit(1);

    if (!job) {
      return NextResponse.json(
        { error: "Job not found" },
        { status: 404 },
      );
    }

    const [membership] = await db
      .select({ role: companyMemberships.role })
      .from(companyMemberships)
      .where(
        and(
          eq(companyMemberships.companyId, job.companyId),
          eq(companyMemberships.accountId, auth.account.id),
          eq(companyMemberships.status, "active"),
        ),
      )
      .limit(1);

    if (
      !membership ||
      !["owner", "admin", "hr_manager", "recruiter"].includes(membership.role)
    ) {
      return NextResponse.json(
        { error: "You are not allowed to update this job" },
        { status: 403 },
      );
    }

    // Auto-saved drafts can be unfinished, so check before one goes live.
    const missing = nextStatus === "published" ? missingForPublishing(job) : [];
    if (missing.length) {
      return NextResponse.json(
        { error: `Finish this draft before publishing: add ${missing.join(" and ")}` },
        { status: 400 },
      );
    }

    const gate = nextStatus === "published" ? await checkJobPublishing(job.id, job.companyId) : null;
    if (gate?.error) {
      return NextResponse.json({ error: gate.error }, { status: 403 });
    }
    const savedStatus = gate?.status ?? (nextStatus as JobStatus);

    await db
      .update(jobs)
      .set({
        status: savedStatus,
        updatedBy: auth.account.id,
        updatedAt: new Date(),
        ...(savedStatus === "published"
          ? publicationDates()
          : {}),
      })
      .where(eq(jobs.id, jobId));

    return NextResponse.json({
      success: true,
      message: savedStatus === "pending_review" ? "Sent to Xedruo for review" : "Job status updated",
    });
  } catch (error) {
    if (error instanceof CentralAuthError) throw error;
    console.error("Job status update failed:", error);

    return NextResponse.json(
      { error: "Unable to update job status" },
      { status: 500 },
    );
  }
});
