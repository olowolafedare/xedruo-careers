/** Badge rules with no database or framework in them, shared by pages and tests. */
import type { BadgeApplicationStatus, BadgePlan } from "../db/schema";

export const badgePlans: { id: BadgePlan; label: string; months: number }[] = [
  { id: "monthly", label: "Monthly", months: 1 },
  { id: "quarterly", label: "Quarterly", months: 3 },
  { id: "half_yearly", label: "6 months", months: 6 },
  { id: "yearly", label: "Yearly", months: 12 },
];

export function isBadgePlan(value: unknown): value is BadgePlan {
  return badgePlans.some(({ id }) => id === value);
}

export function planLabel(plan: string | null | undefined) {
  return badgePlans.find(({ id }) => id === plan)?.label ?? "No end date";
}

/** Adds whole months, so 31 January plus one month is the last day of February. */
export function addPlan(start: Date, plan: BadgePlan) {
  const months = badgePlans.find(({ id }) => id === plan)!.months;
  const end = new Date(start);
  const day = end.getUTCDate();
  end.setUTCDate(1);
  end.setUTCMonth(end.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() + 1, 0)).getUTCDate();
  end.setUTCDate(Math.min(day, lastDay));
  return end;
}

/** Monday to Friday. Public holidays are not known here, so they count as working days. */
export function addBusinessDays(start: Date, days: number) {
  const date = new Date(start);
  let left = days;
  while (left > 0) {
    date.setUTCDate(date.getUTCDate() + 1);
    if (![0, 6].includes(date.getUTCDay())) left -= 1;
  }
  return date;
}

export const openBadgeStatuses = [
  "invited",
  "awaiting_payment",
  "submitted",
  "information_requested",
] as const satisfies BadgeApplicationStatus[];

export const badgeStatusLabels: Record<BadgeApplicationStatus, string> = {
  invited: "Invited",
  awaiting_payment: "Waiting for payment",
  submitted: "Ready to review",
  information_requested: "More details requested",
  approved: "Approved",
  rejected: "Rejected",
  withdrawn: "Cancelled",
};

/** Amounts are kept in the smallest unit, such as kobo. */
export function formatMoney(amount: number, currency: string) {
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency,
    minimumFractionDigits: amount % 100 ? 2 : 0,
  }).format(amount / 100);
}

const signatures: { mime: string; extension: string; matches: (bytes: Uint8Array) => boolean }[] = [
  { mime: "image/jpeg", extension: "jpg", matches: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { mime: "image/png", extension: "png", matches: (b) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 },
  { mime: "image/webp", extension: "webp", matches: (b) => text(b, 0, 4) === "RIFF" && text(b, 8, 12) === "WEBP" },
  { mime: "application/pdf", extension: "pdf", matches: (b) => text(b, 0, 5) === "%PDF-" },
];

function text(bytes: Uint8Array, from: number, to: number) {
  return String.fromCharCode(...bytes.subarray(from, to));
}

/** Reads the file itself. Its name and the type the browser sent can both be wrong. */
export function detectDocumentType(bytes: Uint8Array) {
  const match = signatures.find((signature) => signature.matches(bytes));
  return match ? { mime: match.mime, extension: match.extension } : null;
}
