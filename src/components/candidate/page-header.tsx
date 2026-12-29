import Link from "next/link";
import type { ReactNode } from "react";
import { MessageSquare } from "lucide-react";

export function PageHeader({ title, children, unread = 0 }: { title: string; children: ReactNode; unread?: number }) {
  return (
    <header className="flex items-center justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-2xl font-extrabold leading-tight tracking-tight text-[#0B1B3D] sm:text-3xl">{title}</h1>
        <p className="mt-0.5 text-sm font-medium leading-5 text-[#64748B] sm:text-[15px]">{children}</p>
      </div>
      <Link href="/candidate/messages" aria-label={unread ? `Messages, ${unread} new` : "Messages"} className="relative grid size-12 shrink-0 place-items-center rounded-[14px] bg-white text-[#1746D1] transition hover:bg-blue-50">
        <MessageSquare size={21} aria-hidden="true" />
        {unread > 0 && <span aria-hidden="true" className="absolute -right-1 -top-1 min-w-5 rounded-full bg-[#F5B83D] px-1.5 text-center text-[11px] font-extrabold leading-5 tabular-nums text-[#0A1733]">{unread > 99 ? "99+" : unread}</span>}
      </Link>
    </header>
  );
}
