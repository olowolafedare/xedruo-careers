import { NextRequest, NextResponse } from "next/server";

import { deliverWaiting } from "@/src/lib/applications/deliver";

/** Tries again to send applications that did not reach the employer the first time. Called by the timer. */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    return NextResponse.json({ success: true, ...(await deliverWaiting()) });
  } catch (error) {
    console.error("Application delivery run failed:", error);
    return NextResponse.json({ error: "Application delivery run failed" }, { status: 500 });
  }
}
