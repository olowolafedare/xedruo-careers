import { NextResponse, type NextRequest } from "next/server";
import { and, eq, sql } from "drizzle-orm";

import { getDb } from "@/src/lib/db";
import { companyMemberships, jobs } from "@/src/lib/db/schema";
import { requireApiUser } from "@/src/lib/auth/require-api-user";
import { CentralAuthError } from "@/src/lib/auth/central-auth";
import { withCentralAuthErrors } from "@/src/lib/auth/central-auth-response";
import {
  createJobSlug,
  jobCreationRoles,
  parseJobInput,
  publicationDates,
  toDraftValues,
} from "@/src/features/jobs/schemas/job-schema";
import { checkJobPublishing } from "@/src/lib/admin/job-gate";
import { invalidateCompatibility } from "@/src/lib/ai/job-matching-service";
import { setJobCategory } from "@/src/lib/job-categories-store";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Saves the "Post a job" form, either as a draft or (publish: true) live.
 *
 * The browser picks the job id, so saving twice (an auto-save racing the Post
 * button, a retry, a closing tab) always lands on the same job. Only drafts can
 * be written here: a late auto-save can never overwrite a job that went live.
 */
export const PUT = withCentralAuthErrors(async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ jobId: string }> },
) {
  try {
    const current = await requireApiUser();
    if (!current) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const { jobId } = await params;
    const body: unknown = await request.json().catch(() => null);
    if (!UUID.test(jobId) || !body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
    }

    const input = Object.fromEntries(Object.entries(body));
    const publish = input.publish === true;
    const { companyId, values: parsed, invalidFields } = parseJobInput(input);

    if (publish && invalidFields.length) {
      return NextResponse.json(
        {
          error: `Please check these job details: ${invalidFields.join(", ")}.`,
          invalidFields,
        },
        { status: 400 },
      );
    }
    if (!UUID.test(companyId)) {
      return NextResponse.json({ error: "Choose a company for this job" }, { status: 400 });
    }

    const db = getDb();
    const [membership] = await db
      .select({ role: companyMemberships.role })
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
      !jobCreationRoles.includes(membership.role as (typeof jobCreationRoles)[number])
    ) {
      return NextResponse.json(
        { error: "You cannot create jobs for this company" },
        { status: 403 },
      );
    }

    const gate = publish ? await checkJobPublishing(jobId, companyId) : null;
    if (gate?.error) return NextResponse.json({ error: gate.error }, { status: 403 });
    const live = gate?.status === "published";

    const saved = {
      ...(publish ? parsed : toDraftValues(parsed)),
      updatedBy: current.account.id,
      ...(live ? { status: "published" as const, ...publicationDates() } : {}),
      ...(publish && !live ? { status: "pending_review" as const } : {}),
    };
    const slug = createJobSlug(saved.title);

    const [job] = await db
      .insert(jobs)
      .values({ ...saved, id: jobId, companyId, createdBy: current.account.id, slug })
      .onConflictDoUpdate({
        target: jobs.id,
        set: {
          ...saved,
          updatedAt: new Date(),
          // Follow the title until the job has had a public link.
          slug: sql`case when ${jobs.publishedAt} is null then ${slug} else ${jobs.slug} end`,
        },
        setWhere: and(eq(jobs.companyId, companyId), eq(jobs.status, "draft")),
      })
      .returning({ id: jobs.id, title: jobs.title, status: jobs.status });

    if (!job) {
      return NextResponse.json(
        { error: "This job is no longer a draft. Check it in Manage Jobs." },
        { status: 409 },
      );
    }

    await invalidateCompatibility({ jobId }).catch(() => undefined);

    // The job itself is saved by now, so a category problem must not fail it.
    const categoryId = typeof input.category_id === "string" ? input.category_id : null;
    if (categoryId === "" || (categoryId && UUID.test(categoryId))) {
      await setJobCategory(jobId, categoryId).catch((error) => {
        console.error("Unable to save the job category:", error);
      });
    }

    return NextResponse.json({ job });
  } catch (error) {
    if (error instanceof CentralAuthError) throw error;
    console.error("Unable to save job:", error);
    return NextResponse.json({ error: "Unable to save this job" }, { status: 500 });
  }
});
