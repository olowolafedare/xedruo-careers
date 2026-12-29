"use client";

import { useState } from "react";

/** One bar a day. Move over it, or tab to it and use the arrow keys, to read a day. */
export function DailyBars({ days, noun }: { days: { label: string; value: number }[]; noun: [one: string, many: string] }) {
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(1, ...days.map((day) => day.value));
  const total = days.reduce((sum, day) => sum + day.value, 0);
  const shown = active === null ? null : days[active];
  const name = (value: number) => noun[value === 1 ? 0 : 1];

  return (
    <div>
      <p className="flex items-baseline gap-2" aria-live="polite">
        <span className="text-[28px] font-extrabold leading-none tracking-tight text-[#0B1B3D]">{(shown?.value ?? total).toLocaleString("en")}</span>
        <span className="text-sm text-[#64748B]">{name(shown?.value ?? total)} {shown ? `on ${shown.label}` : `in ${days.length} days`}</span>
      </p>
      <div
        role="group"
        tabIndex={0}
        aria-label={`${total} ${name(total)} in the last ${days.length} days. Use the arrow keys to read each day.`}
        className="mt-5 flex h-32 items-end border-b border-[#CBD5E1]"
        onMouseLeave={() => setActive(null)}
        onBlur={() => setActive(null)}
        onKeyDown={(event) => {
          if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
          event.preventDefault();
          setActive((current) => Math.min(days.length - 1, Math.max(0, (current ?? days.length) + (event.key === "ArrowLeft" ? -1 : current === null ? -1 : 1))));
        }}
      >
        {days.map((day, index) => (
          <div key={day.label} className="flex h-full flex-1 items-end justify-center px-px" onMouseEnter={() => setActive(index)}>
            <div
              style={{ height: day.value ? `${Math.max(3, (day.value / max) * 100)}%` : 0 }}
              className={`w-full max-w-4 rounded-t bg-[#1746D1] transition-opacity dark:bg-[#5C8BFF] ${active === null || active === index ? "" : "opacity-35"}`}
            />
          </div>
        ))}
      </div>
      <div className="mt-2 flex justify-between text-xs text-[#64748B]"><span>{days[0]?.label}</span><span>{days.at(-1)?.label}</span></div>
    </div>
  );
}
