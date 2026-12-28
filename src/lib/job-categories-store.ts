import "server-only";

import { and, asc, eq, inArray, notExists, or, sql, type SQL } from "drizzle-orm";

import { getDb } from "@/src/lib/db";
import { jobCategories, jobCategoryAssignments, jobs } from "@/src/lib/db/schema";
import { getCategoryTitlePattern, JOB_CATEGORIES } from "@/src/lib/job-categories";

export type JobCategoryOption = { id: string; name: string; slug: string };

async function readCategories() {
  return getDb()
    .select({
      id: jobCategories.id,
      name: jobCategories.name,
      slug: jobCategories.slug,
      isActive: jobCategories.isActive,
    })
    .from(jobCategories)
    .orderBy(asc(jobCategories.displayOrder), asc(jobCategories.name));
}

/**
 * Lists the active categories. An empty table is filled the first time it is
 * read, so a new deployment needs no manual database step.
 */
export async function getJobCategories(): Promise<JobCategoryOption[]> {
  let rows = await readCategories();
  if (!rows.length) {
    try {
      await getDb()
        .insert(jobCategories)
        .values(JOB_CATEGORIES.map(({ name, slug }, index) => ({ name, slug, displayOrder: index + 1 })))
        .onConflictDoNothing();
      rows = await readCategories();
    } catch (error) {
      console.error("Unable to set up job categories:", error);
    }
  }
  return rows.filter((row) => row.isActive).map(({ id, name, slug }) => ({ id, name, slug }));
}

/** Jobs filed under a category, plus unfiled jobs whose title belongs in it. */
export function jobInCategory(category: JobCategoryOption): SQL {
  const db = getDb();
  const assigned = inArray(
    jobs.id,
    db
      .select({ jobId: jobCategoryAssignments.jobId })
      .from(jobCategoryAssignments)
      .where(eq(jobCategoryAssignments.categoryId, category.id)),
  );
  const pattern = getCategoryTitlePattern(category.slug);
  if (!pattern) return assigned;

  const unfiled = notExists(
    db
      .select({ id: jobCategoryAssignments.id })
      .from(jobCategoryAssignments)
      .where(eq(jobCategoryAssignments.jobId, jobs.id)),
  );
  return or(assigned, and(unfiled, sql`${jobs.title} ~* ${pattern}`))!;
}

export async function getJobCategoryId(jobId: string) {
  const [row] = await getDb()
    .select({ categoryId: jobCategoryAssignments.categoryId })
    .from(jobCategoryAssignments)
    .where(eq(jobCategoryAssignments.jobId, jobId))
    .limit(1);
  return row?.categoryId ?? "";
}

/** Files a job under one category, or under none when the id is empty. */
export async function setJobCategory(jobId: string, categoryId: string) {
  const db = getDb();
  const clear = db.delete(jobCategoryAssignments).where(eq(jobCategoryAssignments.jobId, jobId));
  if (!categoryId) {
    await clear;
    return;
  }
  // Sent as one transaction, so a job never loses its category halfway.
  await db.batch([
    clear,
    db.insert(jobCategoryAssignments).values({ jobId, categoryId }).onConflictDoNothing(),
  ]);
}
