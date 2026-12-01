import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/src/lib/db";
import { submittedJobs, jobs, companies, accounts } from "@/src/lib/db/schema";
import { requireStaff } from "@/src/lib/auth/require-staff";
import { v4 as uuidv4 } from "uuid";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const { id } = await params;
    const db = getDb();

    const [submission] = await db
      .select()
      .from(submittedJobs)
      .where(eq(submittedJobs.id, id))
      .limit(1);

    if (!submission) {
      return NextResponse.json({ error: "Job submission not found" }, { status: 404 });
    }

    return NextResponse.json({ submission });
  } catch (error) {
    console.error("Error fetching job submission:", error);
    return NextResponse.json({ error: "Failed to fetch job submission" }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest, { params }: RouteParams) {
  try {
    const { staff } = await requireStaff();
    const { id } = await params;
    const body = await request.json();
    const { status, reviewNote } = body;

    const validStatuses = ["pending", "under_review", "approved", "rejected", "published", "archived"];
    if (status && !validStatuses.includes(status)) {
      return NextResponse.json({ error: "Invalid status" }, { status: 400 });
    }

    const db = getDb();

    const [existing] = await db
      .select()
      .from(submittedJobs)
      .where(eq(submittedJobs.id, id))
      .limit(1);

    if (!existing) {
      return NextResponse.json({ error: "Job submission not found" }, { status: 404 });
    }

    const updateData: Record<string, unknown> = {
      updatedAt: new Date(),
    };

    if (status) {
      updateData.status = status;
      updateData.reviewedBy = staff.account.id;
      updateData.reviewedAt = new Date();
    }
    if (reviewNote !== undefined) {
      updateData.reviewNote = reviewNote;
    }

    const [updated] = await db
      .update(submittedJobs)
      .set(updateData)
      .where(eq(submittedJobs.id, id))
      .returning();

    return NextResponse.json({ submission: updated });
  } catch (error) {
    console.error("Error updating job submission:", error);
    if (error instanceof Error && error.message.includes("Unauthorized")) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    if (error instanceof Error && error.message.includes("Forbidden")) {
      return NextResponse.json({ error: "Staff access required" }, { status: 403 });
    }
    return NextResponse.json({ error: "Failed to update job submission" }, { status: 500 });
  }
}