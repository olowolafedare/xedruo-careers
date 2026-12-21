import { NextRequest, NextResponse } from "next/server";
import { getProvider } from "@/src/lib/job-providers";
import { whatjobsConfig } from "@/src/lib/integrations/whatjobs/config";

export async function GET(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET?.trim();
  const authorization = request.headers.get("authorization");
  const isCronTrigger = (request as unknown as { cron?: boolean }).cron === true;

  const authorized =
    (cronSecret && authorization === `Bearer ${cronSecret}`) ||
    isCronTrigger;

  if (!authorized) {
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

    const configuredCountries = whatjobsConfig.getConfiguredCountries();

    if (configuredCountries.length === 0) {
      return NextResponse.json({
        success: false,
        provider: provider.id,
        error: "No WhatJobs publisher IDs configured for any country",
        configuredCountries: [],
        syncedAt: new Date().toISOString(),
      });
    }

    const countryResults: Array<{
      countryCode: string;
      publisherId: string | null;
      success: boolean;
      jobsProcessed: number;
      jobsCreated: number;
      jobsUpdated: number;
      jobsDeleted: number;
      errors: string[];
      durationMs: number;
    }> = [];

    let totalProcessed = 0;
    let totalCreated = 0;
    let totalUpdated = 0;
    let totalDeleted = 0;
    const allErrors: string[] = [];
    let overallSuccess = true;

    const startTime = Date.now();

    for (const countryCode of configuredCountries) {
      const publisherId = whatjobsConfig.getPublisherId(countryCode);
      const countryStart = Date.now();

      try {
        const result = await provider.sync({ country: countryCode });

        countryResults.push({
          countryCode,
          publisherId,
          success: result.success,
          jobsProcessed: result.jobsProcessed,
          jobsCreated: result.jobsCreated,
          jobsUpdated: result.jobsUpdated,
          jobsDeleted: result.jobsDeleted,
          errors: result.errors,
          durationMs: result.durationMs,
        });

        totalProcessed += result.jobsProcessed;
        totalCreated += result.jobsCreated;
        totalUpdated += result.jobsUpdated;
        totalDeleted += result.jobsDeleted;
        allErrors.push(...result.errors);

        if (!result.success) overallSuccess = false;
      } catch (error) {
        countryResults.push({
          countryCode,
          publisherId,
          success: false,
          jobsProcessed: 0,
          jobsCreated: 0,
          jobsUpdated: 0,
          jobsDeleted: 0,
          errors: [error instanceof Error ? error.message : String(error)],
          durationMs: Date.now() - countryStart,
        });
        allErrors.push(`Country ${countryCode}: ${error instanceof Error ? error.message : String(error)}`);
        overallSuccess = false;
      }
    }

    return NextResponse.json({
      success: overallSuccess,
      provider: provider.id,
      configuredCountries,
      totalJobsProcessed: totalProcessed,
      totalJobsCreated: totalCreated,
      totalJobsUpdated: totalUpdated,
      totalJobsDeleted: totalDeleted,
      errors: allErrors,
      countryResults,
      durationMs: Date.now() - startTime,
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
