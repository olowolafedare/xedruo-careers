"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Activity, BadgeCheck, BriefcaseBusiness, Building2, ChartColumn, CreditCard, FileInput, FileText, LayoutDashboard, LogOut,
  Menu, Rss, Search, Send, Settings, ShieldCheck, Users, X, type LucideIcon,
} from "lucide-react";

import ThemeToggle from "@/src/components/shared/theme-toggle";
import { Toaster } from "./action-dialog";

export type QueueCounts = { badges: number; companies: number; jobs: number; submissions: number; delivery: number };
type Item = { href: string; label: string; icon: LucideIcon; count?: keyof QueueCounts; superOnly?: boolean };

const groups: { title?: string; items: Item[] }[] = [
  { items: [{ href: "/admin", label: "Overview", icon: LayoutDashboard }] },
  {
    title: "Review",
    items: [
      { href: "/admin/badges", label: "Blue badges", icon: BadgeCheck, count: "badges" },
      { href: "/admin/companies", label: "Companies", icon: Building2, count: "companies" },
      { href: "/admin/jobs", label: "Jobs", icon: BriefcaseBusiness, count: "jobs" },
      { href: "/admin/job-submissions", label: "Job submissions", icon: FileInput, count: "submissions" },
    ],
  },
  {
    title: "Watch",
    items: [
      { href: "/admin/job-report", label: "Job report", icon: ChartColumn },
      { href: "/admin/users", label: "Users", icon: Users },
      { href: "/admin/applications", label: "Applications", icon: FileText },
      { href: "/admin/delivery", label: "Delivery", icon: Send, count: "delivery" },
      { href: "/admin/payments", label: "Payments", icon: CreditCard },
      { href: "/admin/activity", label: "Activity log", icon: Activity },
    ],
  },
  {
    title: "Site",
    items: [
      { href: "/admin/feeds", label: "Job feeds", icon: Rss },
      { href: "/admin/staff", label: "Staff", icon: ShieldCheck, superOnly: true },
      { href: "/admin/settings", label: "Settings", icon: Settings, superOnly: true },
    ],
  },
];

type Result = { href: string; title: string; detail: string; kind: string };

export function AdminShell({ children, counts, roleLabel, isSuper, email }: { children: ReactNode; counts: QueueCounts; roleLabel: string; isSuper: boolean; email: string }) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const visible = groups.map((group) => ({ ...group, items: group.items.filter((item) => isSuper || !item.superOnly) }));

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen(true);
      }
      if (event.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  async function signOut() {
    await fetch("/api/v1/auth/logout", { method: "POST", credentials: "same-origin" }).catch(() => undefined);
    window.location.assign("/account?next=%2Fadmin");
  }

  return (
    <div className="min-h-screen bg-[#F8FAFF] text-[#0B1B3D]">
      {menuOpen && <button type="button" aria-label="Close menu" className="fixed inset-0 z-30 bg-[#0B1B3D]/50 lg:hidden" onClick={() => setMenuOpen(false)} />}
      <aside className={`fixed inset-y-0 left-0 z-40 flex w-60 flex-col bg-[#0B1B3D] text-white lg:visible lg:translate-x-0 ${menuOpen ? "" : "invisible -translate-x-full"} transition-transform`}>
        <div className="flex h-16 shrink-0 items-center justify-between px-5">
          <Link href="/admin" className="brand-wordmark text-[17px] font-bold">xedruo <span className="font-medium text-[#8AB4FF]">admin</span></Link>
          <button type="button" aria-label="Close menu" onClick={() => setMenuOpen(false)} className="grid size-9 place-items-center rounded-lg text-white/70 hover:bg-white/10 lg:hidden"><X size={18} /></button>
        </div>
        <nav aria-label="Admin" className="flex-1 space-y-5 overflow-y-auto px-3 pb-6 pt-2">
          {visible.map((group, index) => (
            <div key={group.title ?? index}>
              {group.title && <p className="px-3 pb-1.5 text-xs font-medium text-[#8FA3CC]">{group.title}</p>}
              <ul className="space-y-0.5">
                {group.items.map(({ href, label, icon: Icon, count }) => {
                  const current = href === "/admin" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
                  const waiting = count ? counts[count] : 0;
                  return (
                    <li key={href}>
                      <Link href={href} onClick={() => setMenuOpen(false)} aria-current={current ? "page" : undefined} className={`flex h-9 items-center gap-3 rounded-lg px-3 text-[13.5px] font-semibold transition-colors ${current ? "bg-[#1746D1] text-white" : "text-[#C7D3EE] hover:bg-white/10 hover:text-white"}`}>
                        <Icon size={17} strokeWidth={1.9} aria-hidden="true" />
                        {label}
                        {waiting > 0 && <span className={`ml-auto min-w-5 rounded-md px-1.5 text-center text-xs font-bold leading-5 tabular-nums ${current ? "bg-white/20" : "bg-[#F5B83D] text-[#0A1733]"}`}>{waiting > 99 ? "99+" : waiting}<span className="sr-only"> waiting</span></span>}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
        <div className="flex items-center gap-2 border-t border-white/10 px-5 py-4">
          <div className="min-w-0 flex-1"><p className="truncate text-[13px] font-semibold">{email}</p><p className="text-xs text-[#8FA3CC]">{roleLabel}</p></div>
          <button type="button" onClick={signOut} aria-label="Sign out" title="Sign out" className="grid size-9 shrink-0 place-items-center rounded-lg text-white/70 hover:bg-white/10 hover:text-white"><LogOut size={17} /></button>
        </div>
      </aside>

      <div className="lg:pl-60">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-[#E2E8F0] bg-white/95 px-4 backdrop-blur sm:px-8">
          <button type="button" aria-label="Open menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)} className="grid size-10 place-items-center rounded-lg text-[#475569] hover:bg-slate-50 lg:hidden"><Menu size={20} /></button>
          <button type="button" onClick={() => setSearchOpen(true)} className="flex h-10 min-w-0 flex-1 items-center gap-2.5 rounded-lg border border-[#CBD5E1] bg-white px-3 text-left text-sm text-[#64748B] hover:bg-slate-50 sm:max-w-md">
            <Search size={16} aria-hidden="true" className="shrink-0" /><span className="truncate">Find a user, company or job</span>
            <kbd className="ml-auto hidden shrink-0 rounded border border-[#CBD5E1] px-1.5 font-sans text-[11px] font-semibold sm:block">Ctrl K</kbd>
          </button>
          <div className="ml-auto flex items-center gap-4">
            <Link href="/" className="hidden text-sm font-semibold text-[#475569] hover:text-[#1746D1] sm:block">View site</Link>
            <ThemeToggle />
          </div>
        </header>
        <main className="mx-auto max-w-[1280px] space-y-6 px-4 py-7 sm:px-8">{children}</main>
      </div>
      {searchOpen && <QuickSearch pages={visible.flatMap((group) => group.items)} onClose={() => setSearchOpen(false)} />}
      <Toaster />
    </div>
  );
}

function QuickSearch({ pages, onClose }: { pages: Item[]; onClose: () => void }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<{ query: string; results: Result[]; failed?: boolean }>({ query: "", results: [] });
  const [active, setActive] = useState(0);
  const text = query.trim();

  useEffect(() => dialog.current?.showModal(), []);
  useEffect(() => {
    if (text.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`/api/v1/admin/search?q=${encodeURIComponent(text)}`, { signal: controller.signal });
        if (!response.ok) throw new Error();
        setFound({ query: text, results: ((await response.json()) as { results: Result[] }).results });
      } catch {
        if (!controller.signal.aborted) setFound({ query: text, results: [], failed: true });
      }
    }, 200);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [text]);

  const matches: Result[] = [
    ...pages.filter((page) => page.label.toLowerCase().includes(text.toLowerCase())).map((page) => ({ href: page.href, title: page.label, detail: "", kind: "Page" })),
    ...(text.length >= 2 ? found.results : []),
  ];
  const selected = Math.min(active, Math.max(0, matches.length - 1));
  const loading = text.length >= 2 && found.query !== text;
  const go = (result?: Result) => {
    if (!result) return;
    onClose();
    router.push(result.href);
  };

  return (
    <dialog ref={dialog} aria-label="Find anything" onClose={onClose} onClick={(event) => event.target === dialog.current && onClose()} className="mx-auto mb-auto mt-[12vh] w-[min(36rem,calc(100vw-2rem))] overflow-hidden rounded-xl border border-[#E2E8F0] bg-white p-0 text-[#0B1B3D] shadow-2xl backdrop:bg-[#0B1B3D]/50">
      <div className="flex items-center gap-3 border-b border-[#E2E8F0] px-4">
        <Search size={18} aria-hidden="true" className="shrink-0 text-[#94A3B8]" />
        <input
          autoFocus
          role="combobox"
          aria-expanded="true"
          aria-controls="quick-search-results"
          aria-activedescendant={matches.length ? `quick-search-${selected}` : undefined}
          aria-label="Name, email, company or job title"
          placeholder="Name, email, company or job title"
          value={query}
          onChange={(event) => { setQuery(event.target.value); setActive(0); }}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown") { event.preventDefault(); setActive(Math.min(selected + 1, matches.length - 1)); }
            if (event.key === "ArrowUp") { event.preventDefault(); setActive(Math.max(selected - 1, 0)); }
            if (event.key === "Enter") go(matches[selected]);
          }}
          className="h-14 w-full bg-transparent text-[15px] outline-none placeholder:text-[#94A3B8] focus-visible:outline-none!"
        />
      </div>
      <ul id="quick-search-results" role="listbox" aria-label="Results" className="max-h-[50vh] overflow-y-auto p-2">
        {matches.map((result, index) => (
          <li key={result.kind + result.href} id={`quick-search-${index}`} role="option" aria-selected={index === selected}>
            <button type="button" tabIndex={-1} onMouseMove={() => setActive(index)} onClick={() => go(result)} className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm ${index === selected ? "bg-blue-50" : ""}`}>
              <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{result.title}</span>{result.detail && <span className="block truncate text-xs text-[#64748B]">{result.detail}</span>}</span>
              <span className="shrink-0 text-xs text-[#64748B]">{result.kind}</span>
            </button>
          </li>
        ))}
        {!matches.length && <li className="px-3 py-8 text-center text-sm text-[#64748B]">{loading ? "Searching…" : found.failed ? "Search isn't working right now. Try again." : `Nothing matches “${text}”`}</li>}
      </ul>
    </dialog>
  );
}
