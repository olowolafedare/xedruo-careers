import { Megaphone } from "lucide-react";

import { getSiteSettings } from "@/src/lib/admin/settings";

/** A message from staff, set in the admin under Settings. */
export default async function SiteAnnouncement({ audience }: { audience: "candidates" | "recruiters" }) {
  const { announcement } = await getSiteSettings();
  if (!announcement.enabled || !announcement.message || !["all", audience].includes(announcement.audience)) return null;
  return (
    <p className="mb-6 flex items-start gap-3 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm font-medium leading-6 text-blue-900">
      <Megaphone size={18} aria-hidden="true" className="mt-0.5 shrink-0" />
      <span className="min-w-0 break-words">{announcement.message}</span>
    </p>
  );
}
