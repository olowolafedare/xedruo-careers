"use client";

type CompatibilityBadgeProps = {
  score: number | null;
  error?: string | null;
  className?: string;
  showLabel?: boolean;
};

function scoreColor(score: number | null): string {
  if (score === null) return "text-[#64748B] border-[#E2E8F0] bg-[#F8FAFF]";
  if (score >= 80) return "text-emerald-700 border-emerald-100 bg-emerald-50";
  if (score >= 60) return "text-[#1746D1] border-blue-100 bg-blue-50";
  if (score >= 40) return "text-amber-700 border-amber-100 bg-amber-50";
  return "text-rose-700 border-rose-100 bg-rose-50";
}

export default function CompatibilityBadge({
  score,
  error,
  className = "",
  showLabel = true,
}: CompatibilityBadgeProps) {
  const colorClass = scoreColor(score);
  const label =
    error !== null && error !== undefined
      ? "AI unavailable"
      : score === null
        ? "No match data"
        : `${score}% match`;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs font-semibold ${colorClass} ${className}`}
      title={
        error !== null && error !== undefined
          ? `Compatibility score unavailable: ${error}`
          : score === null
            ? "Compatibility score not available"
            : `Job compatibility: ${score}%`
      }
    >
      {error !== null && error !== undefined ? (
        <span className="flex shrink-0 items-center gap-1">
          <svg
            width="12"
            height="12"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="text-current"
          >
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="8" x2="12" y2="12" />
            <line x1="12" y1="16" x2="12.01" y2="16" />
          </svg>
        </span>
      ) : (
        score !== null && (
          <span className="flex shrink-0 items-center gap-1">
            <span className="relative">
              <svg
                width="12"
                height="12"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="3"
                strokeLinecap="round"
                className="absolute -inset-0.5"
              >
                <circle cx="12" cy="12" r="10" />
                <path d="M12 6a6 6 0 0 1 6 6" />
              </svg>
            </span>
          </span>
        )
      )}
      {showLabel && <span>{label}</span>}
    </span>
  );
}
