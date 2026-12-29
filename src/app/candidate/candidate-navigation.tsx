"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { BriefcaseBusiness, ChevronDown, Home, Search, UserRound, Bookmark, CalendarDays, ClipboardCheck, Bell } from "lucide-react";

const jobLinks = [
  { href: "/candidate/applications", label: "My Jobs", short: "Applied", icon: BriefcaseBusiness },
  { href: "/candidate/saved-jobs", label: "Saved Jobs", short: "Saved", icon: Bookmark },
  { href: "/candidate/interviews", label: "Interviews", short: "Interviews", icon: CalendarDays },
  { href: "/candidate/assessments", label: "Assessments", short: "Tests", icon: ClipboardCheck },
  { href: "/candidate/notifications", label: "Notifications", short: "Alerts", icon: Bell },
];

function useCandidateNavigationState() {
  const pathname = usePathname();
  const inJobs = jobLinks.some(({ href }) => pathname === href || pathname.startsWith(`${href}/`));
  const exploreActive = pathname === "/candidate/jobs" || pathname.startsWith("/candidate/jobs/");
  const dashboardActive = pathname === "/candidate/dashboard";
  // Verification is opened from the profile, so Profile stays lit there.
  const profileActive = pathname.startsWith("/candidate/profile") || pathname === "/candidate/verification";
  const itemClass = (active: boolean) => `flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-semibold transition ${active ? "bg-blue-50 text-[#1746D1]" : "text-slate-600 hover:bg-blue-50 hover:text-[#1746D1]"}`;
  return { pathname, inJobs, exploreActive, dashboardActive, profileActive, itemClass };
}

export default function CandidateNavigation() {
  const { pathname, inJobs, exploreActive, dashboardActive, profileActive, itemClass } = useCandidateNavigationState();
  const [expanded, setExpanded] = useState(inJobs);
  const navRef = useRef<HTMLElement>(null);
  const [lastPathname, setLastPathname] = useState(pathname);

  useEffect(() => {
    if (!expanded) return;
    function onPointerDown(event: PointerEvent) {
      if (!navRef.current?.contains(event.target as Node)) setExpanded(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setExpanded(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [expanded]);

  useEffect(() => {
    if (lastPathname !== pathname) {
      setLastPathname(pathname);
      setExpanded(false);
    }
  }, [pathname, lastPathname]);

  return <nav ref={navRef} aria-label="Candidate navigation" className="mt-9 space-y-1">
      <Link href="/candidate/dashboard" aria-current={dashboardActive ? "page" : undefined} className={itemClass(dashboardActive)}><Home size={19} strokeWidth={1.8} />Dashboard</Link>
      <Link href="/candidate/jobs" aria-current={exploreActive ? "page" : undefined} className={itemClass(exploreActive)}><Search size={19} strokeWidth={1.8} />Explore Jobs</Link>
      <button type="button" aria-expanded={expanded} onClick={() => setExpanded((value) => !value)} className={`${itemClass(inJobs)} w-full`}><BriefcaseBusiness size={19} strokeWidth={1.8} />Jobs<ChevronDown size={16} className={`ml-auto transition ${expanded ? "rotate-180" : ""}`} /></button>
      {expanded && <div className="ml-4 space-y-1 border-l border-blue-100 pl-3">{jobLinks.map(({ href, label, icon: Icon }) => {
        const active = pathname === href || pathname.startsWith(`${href}/`);
        return <Link key={href} href={href} aria-current={active ? "page" : undefined} className={`${itemClass(active)} py-2.5 text-[13px]`}><Icon size={17} strokeWidth={1.8} />{label}</Link>;
      })}</div>}
      <Link href="/candidate/profile" aria-current={profileActive ? "page" : undefined} className={itemClass(profileActive)}><UserRound size={19} strokeWidth={1.8} />Profile</Link>
    </nav>
}

export function CandidateMobileNavigation() {
  const { inJobs, exploreActive, dashboardActive, profileActive, itemClass } = useCandidateNavigationState();

  const primaryItemClass = (active: boolean) => `${itemClass(active)} transition-none! min-h-12 min-w-0 flex-col justify-center gap-1 rounded-lg px-0.5 py-1.5 text-[11px] leading-tight`;
  return <nav aria-label="Candidate mobile navigation" className="fixed inset-x-0 bottom-0 z-30 border-t border-blue-100 bg-white/95 px-1 pt-1.5 pb-[max(env(safe-area-inset-bottom),0.5rem)] shadow-[0_-2px_12px_rgba(15,23,42,0.06)] backdrop-blur lg:hidden">
    <div className="grid grid-cols-4 gap-0.5">
      <Link href="/candidate/dashboard" aria-current={dashboardActive ? "page" : undefined} className={primaryItemClass(dashboardActive)}><Home size={19} aria-hidden="true" /><span>Dashboard</span></Link>
      <Link href="/candidate/jobs" aria-current={exploreActive ? "page" : undefined} className={primaryItemClass(exploreActive)}><Search size={19} aria-hidden="true" /><span className="whitespace-nowrap">Explore Jobs</span></Link>
      <Link href="/candidate/applications" aria-current={inJobs ? "page" : undefined} className={primaryItemClass(inJobs)}><BriefcaseBusiness size={19} aria-hidden="true" /><span>Jobs</span></Link>
      <Link href="/candidate/profile" aria-current={profileActive ? "page" : undefined} className={primaryItemClass(profileActive)}><UserRound size={19} aria-hidden="true" /><span>Profile</span></Link>
    </div>
  </nav>;
}

export type JobsTabCounts = { assessments: number; notifications: number };

/** The pages behind "Jobs" on a phone, as icon boxes. On a computer they are in the sidebar. */
export function CandidateJobsTabs({ counts }: { counts: JobsTabCounts }) {
  const { pathname, inJobs } = useCandidateNavigationState();
  if (!inJobs) return null;
  const waiting: Record<string, number> = { "/candidate/assessments": counts.assessments, "/candidate/notifications": counts.notifications };
  // The short names fit all five in one row, so none is hidden off the edge.
  return <nav data-jobs-tabs aria-label="Jobs sections" className="-mx-2 -mt-4 mb-5 sm:mx-0 lg:hidden">
    <div className="grid grid-cols-5 gap-1.5 sm:gap-3">{jobLinks.map(({ href, short, icon: Icon }) => {
      const active = pathname === href || pathname.startsWith(`${href}/`);
      const total = waiting[href] ?? 0;
      return <Link key={href} href={href} aria-current={active ? "page" : undefined} className={`relative flex h-19.5 min-w-0 flex-col items-center justify-center gap-1.5 rounded-[18px] text-[11px] font-bold tracking-tight transition active:scale-95 min-[380px]:text-[11.5px] sm:text-sm ${active ? "bg-[#1746D1] text-white" : "bg-white text-[#0B1B3D]"}`}>
        <Icon size={24} className={active ? "" : "text-[#1746D1]"} aria-hidden="true" />{short}
        {total > 0 && <span className="absolute right-1.5 top-1.5 min-w-4.5 rounded-full bg-[#F5B83D] px-1 text-center text-[11px] font-extrabold leading-4.5 tabular-nums text-[#0A1733]">{total > 9 ? "9+" : total}<span className="sr-only"> waiting</span></span>}
      </Link>;
    })}</div>
  </nav>;
}
