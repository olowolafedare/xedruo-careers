import "server-only";

import { getSiteSettings } from "@/src/lib/admin/settings";
import { isPaystackReady } from "@/src/lib/badges/paystack";
import { getCurrentBadge, getLatestApplication, type BadgeSubject } from "@/src/lib/badges/store";
import { orIfMissing } from "@/src/lib/db/missing-table";

export type VerificationEntry = { text: string; button: string; primary: boolean };

/** What the verification section in a profile says, which depends on how far they are. */
export async function getVerificationEntry(subject: BadgeSubject): Promise<VerificationEntry> {
  const kind = subject.companyId !== undefined ? "company" : "account";
  const [badge, request, { badges: settings }] = await Promise.all([
    orIfMissing(getCurrentBadge(subject), null),
    orIfMissing(getLatestApplication(subject), null),
    getSiteSettings(),
  ]);
  if (badge) return { text: "You are verified. The blue tick shows beside your name.", button: "View my badge", primary: false };
  switch (request?.status) {
    case "invited":
      return { text: "Xedruo invited you to get verified. There is nothing to pay.", button: "Apply for verification", primary: true };
    case "awaiting_payment":
      return { text: "Your application is saved. We start checking it when your payment arrives.", button: "Finish my application", primary: true };
    case "submitted":
      return { text: "We are checking your application.", button: "See my application", primary: false };
    case "information_requested":
      return { text: "We need more details before we can decide.", button: "Update my application", primary: true };
  }
  const canBuy =
    settings.paidEnabled &&
    Object.values(settings[kind]).some(Boolean) &&
    (isPaystackReady() || Boolean(settings.transferInstructions));
  return canBuy
    ? { text: "Show the blue tick beside your name. You need a real ID card to apply.", button: "Apply for verification", primary: true }
    : { text: "The blue tick is by invitation for now. We tell you here when you are invited.", button: "How it works", primary: false };
}
