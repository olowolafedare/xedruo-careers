import "server-only";

import { and, eq, exists, inArray, isNull } from "drizzle-orm";

import { getSiteSettings } from "../admin/settings";
import { getDb } from "../db";
import { badgeApplications, badgePayments, badges } from "../db/schema";
import { checkPaystackPayment } from "./paystack";
import { addBusinessDays, addPlan } from "./rules";
import { notifyBadgeSubject, type BadgeSubject } from "./store";

function toSubject(row: { accountId: string | null; companyId: string | null }): BadgeSubject {
  return row.companyId ? { companyId: row.companyId } : { accountId: row.accountId! };
}

/**
 * Settles a payment that has gone through. The return page and the webhook both call
 * this, often at the same moment. Each batch is one transaction: the badge or request
 * only moves while the payment is still open, so a payment can never count twice.
 */
export async function settlePayment(reference: string, recordedBy?: string) {
  const db = getDb();
  const now = new Date();
  const [payment] = await db.select().from(badgePayments).where(eq(badgePayments.reference, reference)).limit(1);
  if (!payment) return;

  const isOpen = and(eq(badgePayments.id, payment.id), inArray(badgePayments.status, ["pending", "failed"]));
  const stillOpen = exists(db.select({ id: badgePayments.id }).from(badgePayments).where(isOpen));
  const markPaid = db
    .update(badgePayments)
    .set({ status: "paid", paidAt: now, updatedAt: now, ...(recordedBy ? { recordedBy } : {}) })
    .where(isOpen)
    .returning({ id: badgePayments.id });

  if (payment.badgeId) {
    const [badge] = await db.select().from(badges).where(eq(badges.id, payment.badgeId)).limit(1);
    if (badge?.expiresAt && !badge.endedAt) {
      const from = badge.expiresAt > now ? badge.expiresAt : now;
      const [extended, paid] = await db.batch([
        db
          .update(badges)
          .set({ expiresAt: addPlan(from, payment.plan), plan: payment.plan })
          .where(and(eq(badges.id, badge.id), isNull(badges.endedAt), stillOpen))
          .returning({ id: badges.id }),
        markPaid,
      ]);
      if (!paid.length) return;
      if (extended.length) {
        await notifyBadgeSubject(toSubject(badge), { title: "Blue badge extended", message: "Your payment went through and your badge has been extended." });
        return;
      }
    } else if (!(await markPaid).length) return;
  } else if (payment.applicationId) {
    const { badges: settings } = await getSiteSettings();
    const [moved, paid] = await db.batch([
      db
        .update(badgeApplications)
        .set({ status: "submitted", plan: payment.plan, submittedAt: now, reviewDueAt: addBusinessDays(now, settings.reviewDays), updatedAt: now })
        .where(and(eq(badgeApplications.id, payment.applicationId), eq(badgeApplications.status, "awaiting_payment"), stillOpen))
        .returning(),
      markPaid,
    ]);
    if (!paid.length) return;
    if (moved.length) {
      await notifyBadgeSubject(toSubject(moved[0]), {
        title: "Payment received",
        message: `We are now checking your details. This takes up to ${settings.reviewDays} business days.`,
      });
      return;
    }
  } else if (!(await markPaid).length) return;

  // Paid for something that was cancelled or removed in the meantime, so the money goes back.
  await db
    .update(badgePayments)
    .set({ status: "refund_due", updatedAt: new Date() })
    .where(and(eq(badgePayments.id, payment.id), eq(badgePayments.status, "paid")));
}

/** Asks Paystack what really happened. Nothing in the web address or webhook is trusted. */
export async function confirmPaystackPayment(reference: string) {
  const db = getDb();
  const [payment] = await db
    .select()
    .from(badgePayments)
    .where(and(eq(badgePayments.reference, reference), eq(badgePayments.provider, "paystack")))
    .limit(1);
  if (!payment) return "unknown" as const;
  if (!["pending", "failed"].includes(payment.status)) return "paid" as const;

  const result = await checkPaystackPayment(reference);
  if (result.status === "success" && result.reference === reference && result.amount === payment.amount && result.currency === payment.currency) {
    await settlePayment(reference);
    return "paid" as const;
  }
  if (result.status === "success") {
    console.error("Badge payment does not match what was asked for:", { reference });
    return "failed" as const;
  }
  if (["failed", "reversed"].includes(result.status)) {
    await db.update(badgePayments).set({ status: "failed", updatedAt: new Date() }).where(and(eq(badgePayments.id, payment.id), eq(badgePayments.status, "pending")));
    return "failed" as const;
  }
  return "pending" as const;
}
