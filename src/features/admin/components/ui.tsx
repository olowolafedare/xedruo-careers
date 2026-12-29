import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";

/* Colours use the same utility classes as the rest of the site, so dark mode
   picks them up from globals.css. */

export const buttonClass = {
  primary: "inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-[#1746D1] px-3.5 text-[13px] font-bold text-white transition hover:bg-[#1237a8] disabled:opacity-50",
  quiet: "inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-[#CBD5E1] bg-white px-3.5 text-[13px] font-semibold text-[#0B1B3D] transition hover:bg-slate-50 disabled:opacity-50",
  danger: "inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-red-200 bg-white px-3.5 text-[13px] font-semibold text-red-700 transition hover:bg-red-100 disabled:opacity-50",
  dangerSolid: "inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-[#B42318] px-3.5 text-[13px] font-bold text-white transition hover:bg-[#912018] disabled:opacity-50",
};

export const fieldClass =
  "w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0B1B3D] outline-none transition placeholder:text-[#94A3B8] focus:border-[#1746D1] focus:ring-4 focus:ring-blue-100";

export function PageHeader({ title, children, actions }: { title: ReactNode; children?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        <h1 className="text-[26px] font-extrabold leading-tight tracking-tight text-[#0B1B3D]">{title}</h1>
        {children && <p className="mt-1 max-w-2xl text-sm leading-6 text-[#64748B]">{children}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

export function Panel({ title, action, children, flush = false, className = "" }: { title?: ReactNode; action?: ReactNode; children: ReactNode; flush?: boolean; className?: string }) {
  return (
    <section className={`min-w-0 rounded-xl border border-[#E2E8F0] bg-white ${className}`}>
      {title && (
        <div className="flex min-h-12 items-center justify-between gap-3 border-b border-[#E2E8F0] px-5 py-2.5">
          <h2 className="text-[15px] font-bold text-[#0B1B3D]">{title}</h2>
          {action}
        </div>
      )}
      <div className={flush ? "" : "p-5"}>{children}</div>
    </section>
  );
}

const tones = {
  good: "bg-emerald-50 text-emerald-700",
  warning: "bg-amber-50 text-amber-800",
  bad: "bg-red-50 text-red-700",
  info: "bg-blue-50 text-[#1746D1]",
  neutral: "bg-slate-100 text-slate-600",
};
export type Tone = keyof typeof tones;

const statusTones: Record<string, Tone> = {
  approved: "good", published: "good", active: "good", paid: "good", hired: "good", offered: "good",
  pending: "warning", pending_review: "warning", submitted: "warning", awaiting_payment: "warning", information_requested: "warning", refund_due: "warning", under_review: "info",
  rejected: "bad", suspended: "bad", archived: "bad", failed: "bad", removed: "bad",
  invited: "info", interview: "info", shortlisted: "info", assessment: "info",
};

export function Pill({ children, tone = "neutral" }: { children: ReactNode; tone?: Tone }) {
  return <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-semibold tracking-normal ${tones[tone]}`}>{children}</span>;
}

export function StatusPill({ status, label }: { status: string; label?: string }) {
  const text = label ?? status.replaceAll("_", " ");
  return <Pill tone={statusTones[status] ?? "neutral"}>{text.charAt(0).toUpperCase() + text.slice(1)}</Pill>;
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="px-5 py-12 text-center">
      <p className="text-sm font-bold text-[#0B1B3D]">{title}</p>
      {children && <p className="mx-auto mt-1 max-w-md text-sm leading-6 text-[#64748B]">{children}</p>}
    </div>
  );
}

/** A table that scrolls sideways on its own on a phone. */
export function Table({ head, children }: { head: ReactNode[]; children: ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[720px] border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-[#E2E8F0] text-xs font-semibold text-[#64748B]">
            {head.map((cell, index) => <th key={index} scope="col" className="whitespace-nowrap px-5 py-2.5 font-semibold">{cell}</th>)}
          </tr>
        </thead>
        <tbody className="divide-y divide-[#E2E8F0]">{children}</tbody>
      </table>
    </div>
  );
}

export function Row({ children }: { children: ReactNode }) {
  return <tr className="border-[#E2E8F0] transition-colors hover:bg-slate-50">{children}</tr>;
}
export function Cell({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <td className={`px-5 py-3 align-middle text-[#475569] ${className}`}>{children}</td>;
}

/** The main thing in a row, with a quieter line below it. */
export function RowTitle({ href, title, detail, badge }: { href?: string; title: string; detail?: ReactNode; badge?: ReactNode }) {
  return (
    <div className="min-w-0 max-w-[320px]">
      <p className="flex items-center gap-1.5">
        {href ? (
          <Link href={href} className="truncate font-bold text-[#0B1B3D] hover:text-[#1746D1]">{title}</Link>
        ) : (
          <span className="truncate font-bold text-[#0B1B3D]">{title}</span>
        )}
        {badge}
      </p>
      {detail && <p className="mt-0.5 truncate text-xs text-[#64748B]">{detail}</p>}
    </div>
  );
}

function toQuery(params: Record<string, string>) {
  const query = new URLSearchParams(Object.entries(params).filter(([, value]) => value)).toString();
  return query ? `?${query}` : "";
}

/** Filter tabs that live in the address, so a view can be shared or bookmarked. */
export function Tabs({ path, name, value, options, keep = {} }: { path: string; name: string; value: string; options: { value: string; label: string; count?: number }[]; keep?: Record<string, string> }) {
  return (
    <nav aria-label="Filter" className="flex gap-1 overflow-x-auto [scrollbar-width:none]">
      {options.map((option) => {
        const current = option.value === value;
        return (
          <Link
            key={option.value}
            href={path + toQuery({ ...keep, [name]: option.value })}
            aria-current={current ? "page" : undefined}
            className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-3 text-[13px] font-semibold transition ${current ? "bg-[#0B1B3D] text-white dark:bg-[#22396a]" : "text-[#475569] hover:bg-slate-50"}`}
          >
            {option.label}
            {option.count !== undefined && <span className={`tabular-nums ${current ? "text-white/70" : "text-[#94A3B8]"}`}>{option.count}</span>}
          </Link>
        );
      })}
    </nav>
  );
}

export function SearchForm({ path, value, placeholder, keep = {} }: { path: string; value: string; placeholder: string; keep?: Record<string, string> }) {
  return (
    <form action={path} role="search" className="relative w-full sm:w-72">
      {Object.entries(keep).map(([name, kept]) => kept && <input key={name} type="hidden" name={name} value={kept} />)}
      <Search size={16} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#94A3B8]" />
      <input key={value} type="search" name="q" defaultValue={value} placeholder={placeholder} aria-label={placeholder} className={`${fieldClass} pl-9`} />
    </form>
  );
}

export function Toolbar({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] px-3 py-3">{children}</div>;
}

export function Pager({ path, page, pageSize, total, keep = {} }: { path: string; page: number; pageSize: number; total: number; keep?: Record<string, string> }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const from = total ? (page - 1) * pageSize + 1 : 0;
  const link = (target: number) => path + toQuery({ ...keep, page: String(target) });
  const arrow = "grid size-8 place-items-center rounded-lg border border-[#CBD5E1]";
  return (
    <div className="flex items-center justify-between gap-4 border-t border-[#E2E8F0] px-5 py-3 text-xs text-[#64748B]">
      <span className="tabular-nums">{total ? `${from.toLocaleString("en")} to ${Math.min(page * pageSize, total).toLocaleString("en")} of ${total.toLocaleString("en")}` : "Nothing to show"}</span>
      {pages > 1 && (
        <span className="flex items-center gap-2">
          {page > 1 ? <Link href={link(page - 1)} aria-label="Previous page" className={`${arrow} hover:bg-slate-50`}><ChevronLeft size={16} /></Link> : <span className={`${arrow} opacity-40`}><ChevronLeft size={16} /></span>}
          <span className="tabular-nums">Page {page} of {pages}</span>
          {page < pages ? <Link href={link(page + 1)} aria-label="Next page" className={`${arrow} hover:bg-slate-50`}><ChevronRight size={16} /></Link> : <span className={`${arrow} opacity-40`}><ChevronRight size={16} /></span>}
        </span>
      )}
    </div>
  );
}

export function Facts({ items }: { items: [label: string, value: ReactNode][] }) {
  return (
    <dl className="divide-y divide-[#E2E8F0] text-sm">
      {items.map(([label, value]) => (
        <div key={label} className="flex justify-between gap-5 border-[#E2E8F0] py-2.5 first:pt-0 last:pb-0">
          <dt className="shrink-0 text-[#64748B]">{label}</dt>
          <dd className="min-w-0 break-words text-right font-semibold text-[#0B1B3D]">{value || <span className="font-normal text-[#94A3B8]">Not given</span>}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Notice({ tone, children }: { tone: "warning" | "bad" | "info"; children: ReactNode }) {
  const styles = { warning: "border-amber-200 bg-amber-50 text-amber-900", bad: "border-red-200 bg-red-50 text-red-800", info: "border-blue-200 bg-blue-50 text-blue-900" };
  return <div className={`rounded-xl border px-5 py-3.5 text-sm leading-6 ${styles[tone]}`}>{children}</div>;
}
