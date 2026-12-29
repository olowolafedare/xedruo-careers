import "server-only";

import { cache } from "react";
import { z } from "zod";

import { getDb } from "../db";
import { orIfMissing } from "../db/missing-table";
import { siteSettings } from "../db/schema";

const price = z.number().int().positive().nullable().catch(null);
const prices = z
  .object({ monthly: price, quarterly: price, half_yearly: price, yearly: price })
  .catch({ monthly: null, quarterly: null, half_yearly: null, yearly: null });

/** Every setting has a safe default, so a missing or damaged row never breaks a page. */
const badgeSettings = z.object({
  /** Off until prices have been chosen. */
  paidEnabled: z.boolean().catch(false),
  currency: z.string().regex(/^[A-Z]{3}$/).catch("NGN"),
  reviewDays: z.number().int().min(1).max(30).catch(3),
  account: prices,
  company: prices,
  transferInstructions: z.string().catch(""),
});
const jobSettings = z.object({ review: z.enum(["off", "unverified", "all"]).catch("off") });
const announcementSettings = z.object({
  enabled: z.boolean().catch(false),
  message: z.string().catch(""),
  audience: z.enum(["all", "candidates", "recruiters"]).catch("all"),
});

export type BadgeSettings = z.infer<typeof badgeSettings>;
export type JobSettings = z.infer<typeof jobSettings>;
export type AnnouncementSettings = z.infer<typeof announcementSettings>;

export const getSiteSettings = cache(async function getSiteSettings() {
  const rows = await orIfMissing(
    getDb().select({ key: siteSettings.key, value: siteSettings.value }).from(siteSettings),
    [],
  );
  const saved = new Map(rows.map(({ key, value }) => [key, value]));
  return {
    badges: badgeSettings.parse(saved.get("badges") ?? {}),
    jobs: jobSettings.parse(saved.get("jobs") ?? {}),
    announcement: announcementSettings.parse(saved.get("announcement") ?? {}),
  };
});

export async function saveSiteSetting(
  key: "badges" | "jobs" | "announcement",
  value: BadgeSettings | JobSettings | AnnouncementSettings,
  accountId: string,
) {
  const row = { value: value as Record<string, unknown>, updatedBy: accountId, updatedAt: new Date() };
  await getDb()
    .insert(siteSettings)
    .values({ key, ...row })
    .onConflictDoUpdate({ target: siteSettings.key, set: row });
}
