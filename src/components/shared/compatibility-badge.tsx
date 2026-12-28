import { scoreColor } from "@/src/lib/ai/job-matching-pure";

/** How well a job fits the candidate, from 1% to 100%. */
export default function CompatibilityBadge({ score, className = "" }: { score: number; className?: string }) {
  return (
    <span
      title={`This job matches ${score}% of your profile`}
      className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-2.5 py-1 text-xs font-semibold ${scoreColor(score)} ${className}`}
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4" aria-hidden="true">
        <circle cx="12" cy="12" r="9" opacity="0.2" />
        <circle cx="12" cy="12" r="9" pathLength={100} strokeDasharray={`${score} 100`} strokeLinecap="round" transform="rotate(-90 12 12)" />
      </svg>
      {score}% match
    </span>
  );
}
