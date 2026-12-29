"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Bell, BriefcaseBusiness, CalendarDays, ClipboardCheck } from "lucide-react";
import { getJobLook, tints, type Tint } from "./job-icon";

const newsIcons = { application: BriefcaseBusiness, interview: CalendarDays, assessment: ClipboardCheck, other: Bell };
/** Named, because a server page can't hand an icon itself to this component. */
export type NewsIcon = keyof typeof newsIcons;

/** The grid the boxes sit in: two in a row on a phone, more on a wider screen. */
export function BoxGrid({ children, label }: { children: ReactNode; label?: string }) {
  return <ul aria-label={label} className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">{children}</ul>;
}

/** One job (or one piece of news about it) as a box with a big icon on top. */
export function JobBox({ title, icon, tint, logoUrl, lines, href, ended = false, match, corner, step, status, urgent = false, children }: {
  title: string;
  /** Left out, the icon and colour are chosen from the job title. */
  icon?: NewsIcon;
  tint?: Tint;
  logoUrl?: string | null;
  lines: (string | null | undefined)[];
  href?: string;
  /** Greyed out, because nothing more will happen with it. */
  ended?: boolean;
  /** CV match, from 1 to 100. */
  match?: number | null;
  corner?: ReactNode;
  /** How far along the four stages from applied to offer. */
  step?: number;
  status: string;
  urgent?: boolean;
  children?: ReactNode;
}) {
  const [logoFailed, setLogoFailed] = useState(false);
  const [JobIcon, jobTint] = getJobLook(title);
  const Icon = icon ? newsIcons[icon] : JobIcon;
  const showLogo = Boolean(logoUrl && /^https:\/\//.test(logoUrl) && !logoFailed);
  return (
    <li className="relative flex min-w-0 flex-col rounded-[22px] bg-white p-2 transition active:scale-[0.98]">
      <div className={`relative grid h-22 place-items-center rounded-2xl ${match != null ? "pt-5" : ""} ${tints[ended ? "grey" : tint ?? jobTint]}`}>
        {showLogo
          // A logo can fail before this code is running, so it is checked again in the ref.
          // Logos come from many outside sites, which next/image would each need listed.
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={logoUrl ?? ""} alt="" loading="lazy" ref={(image) => { if (image?.complete && !image.naturalWidth) setLogoFailed(true); }} onError={() => setLogoFailed(true)} className={`size-14 rounded-xl bg-white object-contain p-1 ${ended ? "opacity-60 grayscale" : ""}`} />
          : <Icon size={match != null ? 34 : 38} strokeWidth={1.7} aria-hidden="true" />}
        {match != null && <span className="absolute left-2 top-2 rounded-lg bg-white px-2 py-0.5 text-xs font-extrabold tabular-nums">{match}%<span className="sr-only"> match with your CV</span></span>}
      </div>
      <div className="flex flex-1 flex-col px-1.5 pb-1.5 pt-2.5">
        <h2 className="line-clamp-4 break-words text-[15px] font-extrabold leading-tight text-[#0B1B3D]">
          {/* The link covers the whole box. Buttons inside it sit above the link. */}
          {href ? <Link href={href} className="after:absolute after:inset-0 after:rounded-[22px] after:content-[''] focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-[#1746D1]">{title}</Link> : title}
        </h2>
        {lines.filter(Boolean).map((line, index) => <p key={index} className="mt-0.5 break-words text-[13px] font-medium leading-snug text-[#64748B]">{line}</p>)}
        <div className="mt-auto pt-3">
          {step !== undefined && (
            <div role="img" aria-label={`Stage ${step} of 4`} className="mb-1.5 grid grid-cols-4 gap-1">
              {[1, 2, 3, 4].map((stage) => <span key={stage} className={`h-1.5 rounded-full ${stage <= step ? "bg-[#1746D1] dark:bg-[#5C8BFF]" : "bg-[#E2E8F0]"}`} />)}
            </div>
          )}
          <p className={`text-[13px] font-bold ${ended ? "text-[#64748B]" : urgent ? "text-amber-800" : "text-[#0B1B3D]"}`}>{status}</p>
          {children && <div className="relative z-[1] mt-2">{children}</div>}
        </div>
      </div>
      {corner && <div className="absolute right-2 top-2 z-[1]">{corner}</div>}
    </li>
  );
}
