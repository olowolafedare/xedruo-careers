import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { and, eq } from "drizzle-orm";

import { findSubject } from "@/src/features/verification/subject";
import { getSiteSettings } from "@/src/lib/admin/settings";
import { CentralAuthError } from "@/src/lib/auth/central-auth";
import { withCentralAuthErrors } from "@/src/lib/auth/central-auth-response";
import { requireApiUser } from "@/src/lib/auth/require-api-user";
import { getHireuoOrigin } from "@/src/lib/auth/registration-cookie";
import { isPaystackReady, startPaystackPayment } from "@/src/lib/badges/paystack";
import { isBadgePlan } from "@/src/lib/badges/rules";
import { applicationBelongsTo, getCurrentBadge } from "@/src/lib/badges/store";
import { getDb } from "@/src/lib/db";
import { badgeApplications, badgePayments } from "@/src/lib/db/schema";

const problem = (error: string, status = 400) => NextResponse.json({ error }, { status });

/** Opens a Paystack checkout. The price always comes from the settings, never from the browser. */
export const POST = withCentralAuthErrors(async function POST(request: NextRequest) {
  try {
    const auth = await requireApiUser();
    if (!auth) return problem("Sign in again to continue.", 401);
    const body = (await request.json().catch(() => null)) as { subject?: unknown; plan?: unknown } | null;
    const { subject, error } = await findSubject(body?.subject, auth.account.id);
    if (!subject) return problem(error, 403);
    if (!isPaystackReady()) return problem("Card payment isn't available yet.", 503);

    const db = getDb();
    const settings = (await getSiteSettings()).badges;
    if (!settings.paidEnabled) return problem("The badge isn't on sale at the moment.", 403);

    const badge = await getCurrentBadge(subject);
    const [application] = badge
      ? []
      : await db.select().from(badgeApplications).where(and(applicationBelongsTo(subject), eq(badgeApplications.status, "awaiting_payment"))).limit(1);
    if (badge && !badge.expiresAt) return problem("Your badge has no end date, so there is nothing to pay.", 409);
    if (!badge && !application) return problem("Send in your details first.", 409);

    const plan = badge ? body?.plan : application.plan;
    const amount = isBadgePlan(plan) ? settings[subject.companyId ? "company" : "account"][plan] : null;
    if (!isBadgePlan(plan) || !amount) return problem("This plan isn't on sale any more. Choose another one.", 409);
    const email = application?.contactEmail ?? auth.account.email ?? auth.user.email;
    if (!email) return problem("Your account has no email for the receipt. Add one to your profile first.");

    const callbackUrl = new URL("/api/v1/verification/pay/callback", getHireuoOrigin()).toString();
    const reference = `badge-${randomUUID()}`;
    await db.insert(badgePayments).values({ applicationId: application?.id ?? null, badgeId: badge?.id ?? null, payerAccountId: auth.account.id, provider: "paystack", reference, plan, amount, currency: settings.currency });
    const url = await startPaystackPayment({ email, amount, currency: settings.currency, reference, callbackUrl });
    return NextResponse.json({ url });
  } catch (error) {
    if (error instanceof CentralAuthError) throw error;
    console.error("Badge payment could not start:", error);
    return problem("The payment page could not be opened. Try again in a moment.", 502);
  }
});
