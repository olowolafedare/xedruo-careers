"use client";

import { useState } from "react";

const tints = [
  "bg-blue-50 text-[#1746D1]",
  "bg-emerald-50 text-emerald-700",
  "bg-amber-50 text-amber-800",
  "bg-purple-50 text-purple-700",
  "bg-rose-50 text-rose-700",
  "bg-cyan-50 text-cyan-800",
];

/** The employer's logo, or their first letter when there is no logo or it won't load. */
export function CompanyMark({ name, logoUrl }: { name: string | null; logoUrl?: string | null }) {
  const [failed, setFailed] = useState(false);
  if (logoUrl && /^https:\/\//.test(logoUrl) && !failed) {
    // Logos come from many outside sites, which next/image would each need listed.
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={logoUrl} alt="" loading="lazy" ref={(image) => { if (image?.complete && !image.naturalWidth) setFailed(true); }} onError={() => setFailed(true)} className="size-12 shrink-0 rounded-xl border border-[#E2E8F0] bg-white object-contain" />;
  }
  const label = name?.trim() || "?";
  const tint = tints[[...label].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % tints.length];
  return <span aria-hidden="true" className={`grid size-12 shrink-0 place-items-center rounded-xl text-lg font-extrabold ${tint}`}>{[...label][0].toUpperCase()}</span>;
}
