import { NextRequest, NextResponse } from "next/server";

import { isHeadcountConfigured } from "@/src/lib/integrations/headcountlabs/client";
import { syncHeadcountJobs } from "@/src/lib/integrations/headcountlabs/sync";

export async function GET(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET?.trim();
  if (!cronSecret || request.headers.get("authorization") !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isHeadcountConfigured()) {
    return NextResponse.json({ success: false, error: "HEADCOUNTLABS_API_KEY is not set" }, { status: 503 });
  }

  try {
    const result = await syncHeadcountJobs();
    if (result.errors.length) console.error("Headcount Labs update had problems:", result.errors.join(" | "));
    return NextResponse.json(result);
  } catch (error) {
    console.error("Headcount Labs update failed:", error);
    return NextResponse.json({ success: false, error: "Headcount Labs update failed" }, { status: 500 });
  }
}
