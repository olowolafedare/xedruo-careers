import Link from "next/link";

import { VerifiedBadge } from "@/src/components/shared/verified-badge";
import type { VerificationEntry } from "./entry";

export function VerificationCard({ entry, href }: { entry: VerificationEntry; href: string }) {
  return (
    <section className="flex flex-col gap-5 rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs sm:flex-row sm:items-center sm:justify-between sm:p-8">
      <div className="min-w-0">
        <h2 className="flex items-center gap-2 text-lg font-bold text-[#0B1B3D]">Verification <VerifiedBadge size="md" /></h2>
        <p className="mt-1.5 text-sm leading-6 text-[#64748B]">{entry.text}</p>
      </div>
      <Link
        href={href}
        className={`inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl px-5 text-sm font-bold transition ${entry.primary ? "bg-[#1746D1] text-white hover:bg-[#1237a8]" : "border border-[#CBD5E1] bg-white text-[#0B1B3D] hover:bg-slate-50"}`}
      >
        {entry.button}
      </Link>
    </section>
  );
}
