import { NextResponse } from "next/server";
import { eq, inArray, lt } from "drizzle-orm";
import { getDb } from "@/src/lib/db";
import { hireuoJobCompatibility } from "@/src/lib/db/schema";

const CRON_SECRET = process.env.CRON_SECRET;

export async function GET(request: Request) {
  const authHeader = request.headers.get("authorization");

  if (!CRON_SECRET || authHeader !== `Bearer ${CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = getDb();
  const now = new Date();

  try {
    const expired = await db
      .select({ id: hireuoJobCompatibility.id, accountId: hireuoJobCompatibility.accountId, jobId: hireuoJobCompatibility.jobId })
      .from(hireuoJobCompatibility)
      .where(lt(hireuoJobCompatibility.expiresAt, now));

    if (expired.length === 0) {
      return NextResponse.json({
        message: "No expired compatibility scores.",
        expiredCount: 0,
      });
    }

    const expiredIds = expired.map((e) => e.id);

    await db
      .delete(hireuoJobCompatibility)
      .where(inArray(hireuoJobCompatibility.id, expiredIds));

    console.log(`[Cron] Expired ${expired.length} compatibility scores`);

    return NextResponse.json({
      message: `Expired ${expired.length} compatibility scores`,
      expiredCount: expired.length,
      expiredIds,
    });
  } catch (error) {
    console.error("[Cron] Failed to expire compatibility scores:", error);
    return NextResponse.json(
      { error: "Failed to expire compatibility scores" },
      { status: 500 },
    );
  }
}
