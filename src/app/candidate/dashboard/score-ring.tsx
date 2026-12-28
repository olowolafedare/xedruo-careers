/** The match as a ring that fills up, so a list can be compared at a glance. */
export function ScoreRing({ score }: { score: number }) {
  const color = score >= 80 ? "text-emerald-600" : score >= 60 ? "text-[#1746D1]" : score >= 40 ? "text-amber-600" : "text-rose-600";
  return (
    <span className={`relative grid size-14 shrink-0 place-items-center ${color}`}>
      <svg viewBox="0 0 56 56" fill="none" stroke="currentColor" strokeWidth="4.5" className="absolute inset-0" aria-hidden="true">
        <circle cx="28" cy="28" r="25" opacity="0.15" />
        <circle cx="28" cy="28" r="25" pathLength={100} strokeDasharray={`${score} 100`} strokeLinecap="round" transform="rotate(-90 28 28)" />
      </svg>
      <span className="text-[13px] font-extrabold tabular-nums">{score}%<span className="sr-only"> match</span></span>
    </span>
  );
}
