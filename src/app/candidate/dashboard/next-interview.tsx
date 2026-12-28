"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { MapPin, Phone, Video } from "lucide-react";

const formats = {
  video: { label: "Video call", icon: Video },
  phone: { label: "Phone call", icon: Phone },
  onsite: { label: "On-site", icon: MapPin },
};

const noop = () => () => {};

/** Runs in the browser because the time has to be in the candidate's own time zone. */
export function NextInterview({ startsAt, format, jobTitle, companyName }: {
  startsAt: string;
  format: keyof typeof formats;
  jobTitle: string;
  companyName: string | null;
}) {
  const inBrowser = useSyncExternalStore(noop, () => true, () => false);
  const date = new Date(startsAt);
  const show = (options: Intl.DateTimeFormatOptions) => (inBrowser ? date.toLocaleString("en", options) : "\u00a0");
  const { label, icon: Icon } = formats[format];

  return (
    <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs">
      <h2 className="font-bold text-[#0B1B3D]">Next interview</h2>
      <div className="mt-4 flex items-center gap-4">
        <div className="w-16 shrink-0 overflow-hidden rounded-xl border border-[#E2E8F0] text-center">
          <p className="bg-[#1746D1] py-1 text-xs font-bold text-white">{show({ month: "short" })}</p>
          <p className="py-1.5 text-2xl font-extrabold tabular-nums text-[#0B1B3D]">{show({ day: "numeric" })}</p>
        </div>
        <div className="min-w-0">
          <p className="break-words font-bold leading-snug text-[#0B1B3D]">{jobTitle}</p>
          <p className="mt-0.5 break-words text-sm text-[#64748B]">{companyName || "Company not disclosed"}</p>
        </div>
      </div>
      <p className="mt-4 flex items-center gap-2 text-sm font-semibold text-[#475569]">
        <Icon size={16} className="shrink-0 text-[#1746D1]" aria-hidden="true" />
        {label}, {show({ weekday: "long", hour: "numeric", minute: "2-digit" })}
      </p>
      <Link href="/candidate/interviews" className="mt-4 flex min-h-11 items-center justify-center rounded-xl bg-blue-50 px-4 text-sm font-bold text-[#1746D1] transition hover:bg-blue-100">View interview</Link>
    </section>
  );
}
