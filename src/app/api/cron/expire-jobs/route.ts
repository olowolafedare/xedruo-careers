import { NextResponse } from "next/server";
import { and, eq, lt, sql } from "drizzle-orm";
import { getDb } from "@/src/lib/db";
import { jobs, jobStatusEnum } from "@/src/lib/db/schema";

const EXPIRATION_DAYS = 25;
const CRON_SECRET = process.env.CRON_SECRET;

export async function GET(request: Request) {
  const authHeader = request.headers.get("authorization");
  
  if (!CRON_SECRET || authHeader !== `Bearer ${CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = getDb();
  const now = new Date();
  const expirationThreshold = new Date(now.getTime() - EXPIRATION_DAYS * 24 * 60 * 60 * 1000);

  try {

    const expiredJobs = await db
      .select({ id: jobs.id, slug: jobs.slug, title: jobs.title, publishedAt: jobs.publishedAt, expiresAt: jobs.expiresAt })
      .from(jobs)
      .where(and(
        eq(jobs.status, "published"),
        sql`(${jobs.publishedAt} <= ${expirationThreshold.toISOString()} OR ${jobs.expiresAt} <= ${now.toISOString()})`
      ));

    if (expiredJobs.length === 0) {
      return NextResponse.json({
        message: "No jobs to expire",
        expiredCount: 0,
      });
    }

    const expiredIds = expiredJobs.map(j => j.id);


    const placeholders = expiredIds.map(() => "?").join(",");
    await db
      .update(jobs)
      .set({
        status: "archived",
        updatedAt: now,
      })
      .where(sql`${jobs.id} IN (${sql.raw(placeholders)})`, ...expiredIds);


    console.log(`[Cron] Expired ${expiredJobs.length} jobs after ${EXPIRATION_DAYS} days`);

    return NextResponse.json({
      message: `Expired ${expiredJobs.length} jobs`,
      expiredCount: expiredJobs.length,
      expiredJobs: expiredJobs.map(j => ({
        id: j.id,
        slug: j.slug,
        title: j.title,
        publishedAt: j.publishedAt,
        expiresAt: j.expiresAt,
      })),
    });
  } catch (error) {
    console.error("[Cron] Failed to expire jobs:", error);
    return NextResponse.json(
      { error: "Failed to expire jobs" },
      { status: 500 }
    );
  }
}