import Link from "next/link";
import { ExternalLink } from "lucide-react";

import type { ApplyRoute } from "@/src/lib/applications/route";
import type { JobState } from "@/src/lib/applications/job-state";

const states = {
  open: { label: "Open for applications", dot: "bg-emerald-600" },
  paused: { label: "Applications paused", dot: "bg-amber-500" },
  closed: { label: "Applications closed", dot: "bg-slate-500" },
  unavailable: { label: "Not available on Hireuo", dot: "bg-amber-500" },
};

/** The apply box on a job page: whether the job is open, and the one thing to do next. */
export default function ApplyPanel({ state, route, slug, employer, applicationId, showAdvertLink, closesOn }: {
  state: Exclude<JobState, "hidden">;
  route: ApplyRoute;
  slug: string;
  employer: string;
  applicationId: string | null;
  showAdvertLink: boolean;
  closesOn: Date | null;
}) {
  const shown = state === "open" && route.kind === "external" ? "unavailable" : state;
  const { label, dot } = states[shown];
  const text = {
    open: closesOn ? `Apply here on Hireuo by ${closesOn.toLocaleDateString("en", { dateStyle: "medium", timeZone: "UTC" })}.` : "Apply here on Hireuo. You won't be sent to another site.",
    paused: `${employer} has paused this job for now. Save it and check back later.`,
    closed: "This job no longer takes applications.",
    unavailable: `${employer} doesn't take applications through Hireuo yet.`,
  }[shown];

  return (
    <div className="min-w-0 space-y-4">
      <div>
        <h2 className="flex items-center gap-2.5 font-bold text-[#0B1B3D]"><span aria-hidden="true" className={`size-2.5 shrink-0 rounded-full ${dot}`} />{label}</h2>
        {!applicationId && <p className="mt-1.5 break-words text-sm leading-6 text-[#64748B]">{text}</p>}
      </div>
      {applicationId ? (
        <div>
          <p className="break-words rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">You have applied for this job</p>
          <Link href={`/candidate/applications/${applicationId}`} className="mt-3 inline-flex text-sm font-bold text-[#1746D1] hover:underline">See your application</Link>
        </div>
      ) : shown === "open" ? (
        <Link href={`/jobs/${slug}/apply`} className="block w-full rounded-xl bg-[#1746D1] px-5 py-3.5 text-center text-sm font-bold text-white shadow-xs transition hover:bg-[#1237a8]">Apply on Hireuo</Link>
      ) : shown === "unavailable" && showAdvertLink && route.kind === "external" && route.url ? (
        <a href={route.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#1746D1] hover:underline">See the original advert<ExternalLink size={14} aria-hidden="true" /><span className="sr-only"> (opens another site)</span></a>
      ) : null}
    </div>
  );
}
