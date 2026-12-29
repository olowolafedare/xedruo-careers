import { eq } from "drizzle-orm";

import { formatDate } from "@/src/features/admin/format";
import { getSiteSettings } from "@/src/lib/admin/settings";
import { isPaystackReady } from "@/src/lib/badges/paystack";
import { badgePlans, formatMoney } from "@/src/lib/badges/rules";
import { getCurrentBadge, getLatestApplication, type BadgeSubject } from "@/src/lib/badges/store";
import { getDb } from "@/src/lib/db";
import { badgeDocuments } from "@/src/lib/db/schema";
import { VerificationCenter } from "./verification-center";

/** The same page for a person and a company. Only the words and the form differ. */
export async function VerificationPage({ subject, name, hasEmail, payment }: { subject: BadgeSubject; name: string; hasEmail: boolean; payment: string }) {
  const kind = subject.companyId !== undefined ? "company" : "account";
  const [{ badges: settings }, badge, latest] = await Promise.all([getSiteSettings(), getCurrentBadge(subject), getLatestApplication(subject)]);
  const documents = latest ? await getDb().select({ kind: badgeDocuments.kind, name: badgeDocuments.originalName }).from(badgeDocuments).where(eq(badgeDocuments.applicationId, latest.id)) : [];
  const canPay = settings.paidEnabled && (isPaystackReady() || Boolean(settings.transferInstructions));
  const plans = canPay
    ? badgePlans.flatMap(({ id, label, months }) => {
        const amount = settings[kind][id];
        return amount ? [{ id, label, price: formatMoney(amount, settings.currency), perMonth: months > 1 ? formatMoney(Math.round(amount / months / 100) * 100, settings.currency) : null }] : [];
      })
    : [];
  return (
    <VerificationCenter
      kind={kind}
      name={name}
      needsEmail={!hasEmail}
      payment={payment}
      reviewDays={settings.reviewDays}
      plans={plans}
      cardReady={isPaystackReady()}
      transferInstructions={settings.transferInstructions}
      badge={badge && { since: formatDate(badge.startsAt), ends: badge.expiresAt ? formatDate(badge.expiresAt) : null }}
      request={latest && {
        id: latest.id,
        route: latest.route,
        status: latest.status,
        plan: latest.plan,
        price: latest.plan && settings[kind][latest.plan] ? formatMoney(settings[kind][latest.plan]!, settings.currency) : null,
        inviteMessage: latest.inviteMessage,
        note: latest.reviewNote,
        dueAt: latest.reviewDueAt ? formatDate(latest.reviewDueAt) : null,
        answers: { legalName: latest.legalName ?? "", registrationNumber: latest.registrationNumber ?? "", address: latest.address ?? "", link: latest.link ?? "", contactEmail: latest.contactEmail ?? "", statement: latest.statement ?? "" },
        documents,
      }}
    />
  );
}
