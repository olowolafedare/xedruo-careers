import { NextResponse, type NextRequest } from "next/server";
import { eq, sql } from "drizzle-orm";

import { getHireuoOrigin } from "@/src/lib/auth/registration-cookie";
import { confirmPaystackPayment } from "@/src/lib/badges/payments";
import { getDb } from "@/src/lib/db";
import { badgeApplications, badgePayments, badges } from "@/src/lib/db/schema";

/** Paystack sends people back here. The result comes from Paystack, not from this address. */
export async function GET(request: NextRequest) {
  const reference = request.nextUrl.searchParams.get("reference") ?? "";
  let result = "pending";
  let isCompany = false;
  try {
    const [payment] = await getDb()
      .select({ companyId: sql<string | null>`COALESCE(${badgeApplications.companyId}, ${badges.companyId})` })
      .from(badgePayments)
      .leftJoin(badgeApplications, eq(badgePayments.applicationId, badgeApplications.id))
      .leftJoin(badges, eq(badgePayments.badgeId, badges.id))
      .where(eq(badgePayments.reference, reference))
      .limit(1);
    isCompany = Boolean(payment?.companyId);
    result = await confirmPaystackPayment(reference);
  } catch (error) {
    console.error("Badge payment could not be checked:", error);
  }
  const response = NextResponse.redirect(new URL(`/${isCompany ? "recruiter" : "candidate"}/verification?payment=${result}`, getHireuoOrigin()), 303);
  response.headers.set("Cache-Control", "no-store");
  return response;
}
