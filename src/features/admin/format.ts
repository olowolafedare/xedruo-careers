/** Fixed locale and time zone, so the server and every member of staff see the same thing. */
const timeZone = "Africa/Lagos";
const dateFormat = new Intl.DateTimeFormat("en-GB", { timeZone, day: "numeric", month: "short", year: "numeric" });
const dateTimeFormat = new Intl.DateTimeFormat("en-GB", { timeZone, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export const formatDate = (date: Date | null | undefined) => (date ? dateFormat.format(date) : "Never");
export const formatDateTime = (date: Date | null | undefined) => (date ? dateTimeFormat.format(date) : "Never");

export function timeAgo(date: Date, now = new Date()) {
  const minutes = Math.round((date.getTime() - now.getTime()) / 60_000);
  const relative = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
  if (minutes === 0) return "just now";
  if (Math.abs(minutes) < 60) return relative.format(minutes, "minute");
  if (Math.abs(minutes) < 60 * 24) return relative.format(Math.round(minutes / 60), "hour");
  return relative.format(Math.round(minutes / (60 * 24)), "day");
}

/** "under_review" becomes "Under review". */
export function humanize(value: string) {
  const text = value.replaceAll("_", " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function readParam(value: string | string[] | undefined) {
  return (Array.isArray(value) ? value[0] : value)?.trim().slice(0, 120) ?? "";
}

export function readPage(value: string | string[] | undefined) {
  const page = Number(readParam(value));
  return Number.isInteger(page) && page > 0 ? Math.min(page, 10_000) : 1;
}

export const likePattern = (value: string) => `%${value.replace(/[\\%_]/g, "\\$&")}%`;

export const isUuid = (value: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

export type SearchParams = Promise<Record<string, string | string[] | undefined>>;
