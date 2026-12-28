import Link from "next/link";
import type { ReactNode } from "react";
import { CheckCircle2, ChevronRight } from "lucide-react";
import type { ProfileCompletion, ProfileTab } from "@/src/lib/candidate/profile-completion";

const MAX_STEPS = 4;
const stepClass =
  "flex min-h-11 w-full items-center gap-3 rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2 text-left text-sm font-semibold text-[#0B1B3D] transition hover:border-blue-200 hover:text-[#1746D1]";

/** Shows how complete the profile is and the next things to fill in. */
export function ProfileProgress({
  completion,
  onSelect,
  children,
}: {
  completion: ProfileCompletion;
  /** Opens a step on the profile page. Without it, each step is a link there. */
  onSelect?: (tab: ProfileTab) => void;
  children?: ReactNode;
}) {
  const { percent, missing } = completion;
  const done = percent === 100;
  // The profile page has its own CV button right above the steps.
  const steps = onSelect ? missing.filter(({ key }) => key !== "resume") : missing;

  return (
    <section aria-label="Profile progress" className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs sm:p-6">
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="font-bold text-[#0B1B3D]">{done ? "Your profile is complete" : `Your profile is ${percent}% complete`}</h2>
        {done
          ? <CheckCircle2 size={20} className="shrink-0 self-center text-emerald-600" aria-hidden="true" />
          : <span className="shrink-0 text-sm font-bold text-[#1746D1]">{100 - percent}% left</span>}
      </div>
      <div
        role="progressbar"
        aria-label="Profile completed"
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
        className="mt-3 h-2.5 overflow-hidden rounded-full bg-blue-50"
      >
        <div className={`h-full rounded-full transition-all duration-500 ${done ? "bg-emerald-600" : "bg-[#1746D1]"}`} style={{ width: `${percent}%` }} />
      </div>
      {!done && <p className="mt-3 text-sm leading-6 text-[#64748B]">The more you fill in, the better we can match you to jobs</p>}
      {children}
      {steps.length > 0 && (
        <ul className="mt-4 grid gap-2 sm:grid-cols-2">
          {steps.slice(0, MAX_STEPS).map(({ key, label, points, tab }) => {
            const content = <>
              <span className="min-w-0 flex-1">{label}</span>
              <span className="shrink-0 text-xs font-bold text-[#1746D1]">+{points}%</span>
              <ChevronRight size={16} className="shrink-0 text-[#94A3B8]" aria-hidden="true" />
            </>;
            return (
              <li key={key}>
                {onSelect
                  ? <button type="button" onClick={() => onSelect(tab)} className={stepClass}>{content}</button>
                  : <Link href={`/candidate/profile?tab=${tab}`} className={stepClass}>{content}</Link>}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
