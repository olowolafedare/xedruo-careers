import { NextRequest, NextResponse } from "next/server";
import { getProvider } from "@/src/lib/job-providers";

export async function GET(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET?.trim();
  const authorization = request.headers.get("authorization");

  if (!cronSecret || authorization !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const provider = getProvider("whatjobs");

    if (!provider) {
      return NextResponse.json(
        { error: "WhatJobs provider not registered" },
        { status: 404 },
      );
    }

    const result = await provider.sync();

    return NextResponse.json({
      success: result.success,
      provider: provider.id,
      jobsProcessed: result.jobsProcessed,
      jobsCreated: result.jobsCreated,
      jobsUpdated: result.jobsUpdated,
      jobsDeleted: result.jobsDeleted,
      errors: result.errors,
      durationMs: result.durationMs,
      syncedAt: new Date().toISOString(),
    });
  } catch (error) {
    console.error("WhatJobs sync failed:", error);
    return NextResponse.json(
      { error: "WhatJobs sync failed" },
      { status: 500 },
    );
  }
}
