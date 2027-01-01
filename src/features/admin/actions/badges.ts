"use server";

import { and, eq, isNull } from "drizzle-orm";

import { getSiteSettings, saveSiteSetting } from "@/src/lib/admin/settings";
import { settlePayment } from "@/src/lib/badges/payments";
import { addPlan, badgePlans, isBadgePlan } from "@/src/lib/badges/rules";
import { getCurrentBadge, giveBadge, notifyBadgeSubject, type BadgeSubject } from "@/src/lib/badges/store";
import { getDb } from "@/src/lib/db";
import { accounts, badgeApplications, badgeDocuments, badgePayments, badges, companies } from "@/src/lib/db/schema";
import { ActionError, type ActionResult } from "../action-result";
import { readId, readText, runStaffAction } from "../run-action";

async function readSubject(form: FormData): Promise<BadgeSubject> {
  const id = readId(form);
  const db = getDb();
  if (form.get("subject") === "company") {
    const [company] = await db.select({ id: companies.id }).from(companies).where(eq(companies.id, id)).limit(1);
    if (!company) throw new ActionError("This company no longer exists.");
    return { companyId: id };
  }
  const [account] = await db.select({ id: accounts.id }).from(accounts).where(eq(accounts.id, id)).limit(1);
  if (!account) throw new ActionError("This account no longer exists.");
  return { accountId: id };
}

const subjectOf = (row: { accountId: string | null; companyId: string | null }): BadgeSubject =>
  row.companyId ? { companyId: row.companyId } : { accountId: row.accountId! };
const describe = (subject: BadgeSubject): [entityType: string, entityId: string] =>
  subject.companyId !== undefined ? ["company", subject.companyId] : ["account", subject.accountId];

export async function inviteToBadge(_: ActionResult, form: FormData) {
  return runStaffAction("badges.manage", async ({ accountId, log }) => {
    const subject = await readSubject(form);
    const message = readText(form, "message", { label: "The message", max: 600 });
    if (await getCurrentBadge(subject)) throw new ActionError("They already have the blue badge.");
    const [invite] = await getDb()
      .insert(badgeApplications)
      .values({ accountId: subject.accountId ?? null, companyId: subject.companyId ?? null, route: "invited", status: "invited", invitedBy: accountId, invitedAt: new Date(), inviteMessage: message || null })
      .onConflictDoNothing()
      .returning({ id: badgeApplications.id });
    if (!invite) throw new ActionError("They already have an open badge request.");
    await notifyBadgeSubject(subject, {
      title: "You're invited to get the blue badge",
      message: message || "Your activity on Xedruo Career stood out. Send your details for review to get the verified badge at no cost.",
    });
    await log("badge.invited", ...describe(subject), { applicationId: invite.id });
    return "Invitation sent";
  });
}

export async function cancelInvite(_: ActionResult, form: FormData) {
  return runStaffAction("badges.manage", async ({ log }) => {
    const id = readId(form);
    const [cancelled] = await getDb()
      .update(badgeApplications)
      .set({ status: "withdrawn", updatedAt: new Date() })
      .where(and(eq(badgeApplications.id, id), eq(badgeApplications.status, "invited")))
      .returning();
    if (!cancelled) throw new ActionError("This invitation has already been answered.");
    await log("badge.invite_cancelled", ...describe(subjectOf(cancelled)));
    return "Invitation cancelled";
  });
}

export async function reviewBadge(_: ActionResult, form: FormData) {
  return runStaffAction("badges.manage", async ({ accountId, log }) => {
    const id = readId(form);
    const decision = form.get("decision");
    if (decision !== "approved" && decision !== "rejected" && decision !== "information_requested") throw new ActionError("Choose a decision.");
    const note = readText(form, "reason", { label: "A reason", required: decision !== "approved" });
    const db = getDb();
    const now = new Date();

    const [application] = await db.select().from(badgeApplications).where(eq(badgeApplications.id, id)).limit(1);
    if (!application) throw new ActionError("This request no longer exists.");
    if (application.submittedBy === accountId || application.accountId === accountId) throw new ActionError("You can't review your own request. Ask another admin.");

    if (decision === "approved") {
      if (!["idGenuine", "idCurrent", "nameMatches"].every((name) => form.get(name) === "on")) throw new ActionError("Tick every check before you approve.");
      const [idCard] = await db.select({ id: badgeDocuments.id }).from(badgeDocuments).where(and(eq(badgeDocuments.applicationId, id), eq(badgeDocuments.kind, "id_front"))).limit(1);
      if (!idCard) throw new ActionError("There is no ID card on this request, so it can't be approved.");
    }

    const [decided] = await db
      .update(badgeApplications)
      .set({ status: decision, reviewedBy: accountId, reviewedAt: now, reviewNote: note || null, updatedAt: now })
      .where(and(eq(badgeApplications.id, id), eq(badgeApplications.status, "submitted")))
      .returning();
    if (!decided) throw new ActionError("This request isn't waiting for review any more.");
    const subject = subjectOf(decided);

    if (decision === "approved") {
      const plan = decided.route === "paid" ? decided.plan : null;
      try {
        await giveBadge(subject, { route: decided.route, plan, expiresAt: plan ? addPlan(now, plan) : null, applicationId: id, grantedBy: accountId });
      } catch (error) {
        await db.update(badgeApplications).set({ status: "submitted", reviewedBy: null, reviewedAt: null }).where(eq(badgeApplications.id, id));
        if (await getCurrentBadge(subject)) throw new ActionError("They already have the blue badge.");
        throw error;
      }
      await notifyBadgeSubject(subject, { title: "Your blue badge is live", message: "Your details were approved. The badge now shows beside your name." });
    } else if (decision === "rejected") {
      const refunds = await db
        .update(badgePayments)
        .set({ status: "refund_due", updatedAt: now })
        .where(and(eq(badgePayments.applicationId, id), eq(badgePayments.status, "paid")))
        .returning({ id: badgePayments.id });
      await notifyBadgeSubject(subject, { title: "Badge request not approved", message: refunds.length ? `${note} Your payment will be refunded.` : note });
    } else {
      await notifyBadgeSubject(subject, { title: "More details needed for your badge", message: note });
    }
    await log(`badge.${decision}`, ...describe(subject), { applicationId: id, note: note || undefined });
    return { approved: "Badge granted", rejected: "Request rejected", information_requested: "Asked for more details" }[decision];
  });
}

/** Gives a badge straight away, without a request. */
export async function grantBadge(_: ActionResult, form: FormData) {
  return runStaffAction("badges.manage", async ({ accountId, log }) => {
    const subject = await readSubject(form);
    if (subject.accountId === accountId) throw new ActionError("You can't give yourself the badge. Ask another admin.");
    const reason = readText(form, "reason", { label: "A reason", required: true });
    const length = form.get("length");
    const plan = isBadgePlan(length) ? length : null;
    if (await getCurrentBadge(subject)) throw new ActionError("They already have the blue badge.");
    await giveBadge(subject, { route: "granted", plan, expiresAt: plan ? addPlan(new Date(), plan) : null, grantedBy: accountId });
    await notifyBadgeSubject(subject, { title: "You have the blue badge", message: "Xedruo has verified you. The badge now shows beside your name." });
    await log("badge.granted", ...describe(subject), { reason, plan });
    return "Badge granted";
  });
}

export async function removeBadge(_: ActionResult, form: FormData) {
  return runStaffAction("badges.manage", async ({ accountId, log }) => {
    const subject = await readSubject(form);
    const reason = readText(form, "reason", { label: "A reason", required: true });
    const [ended] = await getDb()
      .update(badges)
      .set({ endedAt: new Date(), endedBy: accountId, endedReason: reason })
      .where(and(subject.companyId !== undefined ? eq(badges.companyId, subject.companyId) : eq(badges.accountId, subject.accountId), isNull(badges.endedAt)))
      .returning({ id: badges.id });
    if (!ended) throw new ActionError("They don't have the badge any more.");
    await notifyBadgeSubject(subject, { title: "Your blue badge was removed", message: reason });
    await log("badge.removed", ...describe(subject), { reason });
    return "Badge removed";
  });
}

/** For a bank transfer that staff have seen arrive. */
export async function recordTransfer(_: ActionResult, form: FormData) {
  return runStaffAction("payments.manage", async ({ accountId, log }) => {
    const id = readId(form);
    const reference = readText(form, "reference", { label: "The bank reference", required: true, max: 100 });
    const db = getDb();
    const [application] = await db.select().from(badgeApplications).where(and(eq(badgeApplications.id, id), eq(badgeApplications.status, "awaiting_payment"))).limit(1);
    if (!application?.plan) throw new ActionError("This request isn't waiting for a payment.");
    const amount = Math.round(Number(readText(form, "amount", { label: "The amount", required: true, max: 15 })) * 100);
    if (!Number.isSafeInteger(amount) || amount <= 0 || amount > 2_000_000_000) throw new ActionError("Enter the amount as a number, such as 5000.");
    const { badges: settings } = await getSiteSettings();
    const [payment] = await db
      .insert(badgePayments)
      .values({ applicationId: id, payerAccountId: application.submittedBy, provider: "manual", reference: `transfer:${reference}`, plan: application.plan, amount, currency: settings.currency, recordedBy: accountId })
      .onConflictDoNothing()
      .returning({ reference: badgePayments.reference });
    if (!payment) throw new ActionError("A payment with this reference has already been recorded.");
    await settlePayment(payment.reference, accountId);
    await log("payment.recorded", "badge_application", id, { reference, amount });
    return "Payment recorded. The request is ready to review";
  });
}

export async function markRefunded(_: ActionResult, form: FormData) {
  return runStaffAction("payments.manage", async ({ log }) => {
    const id = readId(form);
    const [refunded] = await getDb()
      .update(badgePayments)
      .set({ status: "refunded", updatedAt: new Date() })
      .where(and(eq(badgePayments.id, id), eq(badgePayments.status, "refund_due")))
      .returning({ reference: badgePayments.reference });
    if (!refunded) throw new ActionError("This payment isn't waiting for a refund.");
    await log("payment.refunded", "payment", id, { reference: refunded.reference });
    return "Marked as refunded";
  });
}

function readPrices(form: FormData, owner: "account" | "company") {
  return Object.fromEntries(
    badgePlans.map(({ id, label }) => {
      const typed = readText(form, `${owner}.${id}`, { label, max: 15 }).replaceAll(",", "");
      if (!typed) return [id, null];
      const amount = Math.round(Number(typed) * 100);
      if (!Number.isSafeInteger(amount) || amount <= 0 || amount > 2_000_000_000) throw new ActionError(`Check the ${label.toLowerCase()} price. Use a number, such as 5000.`);
      return [id, amount];
    }),
  ) as Record<(typeof badgePlans)[number]["id"], number | null>;
}

export async function saveBadgeSettings(_: ActionResult, form: FormData) {
  return runStaffAction("settings.manage", async ({ accountId, log }) => {
    const currency = readText(form, "currency", { label: "A currency", required: true, max: 3 }).toUpperCase();
    if (!/^[A-Z]{3}$/.test(currency)) throw new ActionError("Use a 3-letter currency code, such as NGN.");
    const reviewDays = Number(form.get("reviewDays"));
    if (!Number.isInteger(reviewDays) || reviewDays < 1 || reviewDays > 30) throw new ActionError("Review time must be from 1 to 30 business days.");
    const account = readPrices(form, "account");
    const company = readPrices(form, "company");
    const paidEnabled = form.get("paidEnabled") === "on";
    if (paidEnabled && ![...Object.values(account), ...Object.values(company)].some(Boolean)) throw new ActionError("Set at least one price before you start selling the badge.");
    const value = { paidEnabled, currency, reviewDays, account, company, transferInstructions: readText(form, "transferInstructions", { label: "The transfer instructions" }) };
    await saveSiteSetting("badges", value, accountId);
    await log("settings.badges", "settings", "badges", { paidEnabled, currency, reviewDays, account, company });
    return "Badge settings saved";
  });
}

export async function saveJobSettings(_: ActionResult, form: FormData) {
  return runStaffAction("settings.manage", async ({ accountId, log }) => {
    const review = form.get("review");
    if (review !== "off" && review !== "unverified" && review !== "all") throw new ActionError("Choose an option.");
    await saveSiteSetting("jobs", { review }, accountId);
    await log("settings.jobs", "settings", "jobs", { review });
    return "Job review setting saved";
  });
}

export async function saveApplicationLinks(_: ActionResult, form: FormData) {
  return runStaffAction("settings.manage", async ({ accountId, log }) => {
    const advertLink = form.get("advertLink") === "on";
    await saveSiteSetting("applications", { advertLink }, accountId);
    await log("settings.applications", "settings", "applications", { advertLink });
    return "Applications setting saved";
  });
}

export async function saveAnnouncement(_: ActionResult, form: FormData) {
  return runStaffAction("settings.manage", async ({ accountId, log }) => {
    const enabled = form.get("enabled") === "on";
    const message = readText(form, "message", { label: "A message", required: enabled, max: 280 });
    const audience = form.get("audience");
    if (audience !== "all" && audience !== "candidates" && audience !== "recruiters") throw new ActionError("Choose who sees it.");
    await saveSiteSetting("announcement", { enabled, message, audience }, accountId);
    await log("settings.announcement", "settings", "announcement", { enabled, message, audience });
    return enabled ? "Announcement is showing" : "Announcement is off";
  });
}
