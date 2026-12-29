import Link from "next/link";
import { connection } from "next/server";

import { requireUser } from "@/src/lib/auth/require-user";

export const metadata = { title: "Admin access", robots: { index: false } };

/** Shown to someone who is signed in but not on the staff. */
export default async function AdminAccessPage() {
  await connection();
  const { account } = await requireUser("/admin");
  return (
    <main className="grid min-h-screen place-items-center bg-[#F8FAFF] px-5 py-12 text-[#0B1B3D]">
      <section className="w-full max-w-lg rounded-2xl border border-[#E2E8F0] bg-white p-7 sm:p-9">
        <h1 className="text-2xl font-extrabold tracking-tight">This account isn’t on the staff</h1>
        <p className="mt-2 text-sm leading-6 text-[#64748B]">You’re signed in as {account.email ?? "this account"}. A super admin can add you from the Staff page. They need your account ID:</p>
        <p className="mt-4 select-all break-all rounded-lg border border-[#CBD5E1] bg-[#F8FAFF] px-4 py-3 text-sm font-bold">{account.id}</p>
        <p className="mt-4 text-sm leading-6 text-[#64748B]">Setting up the first super admin? Follow step 2 in ADMIN-SETUP.md with this ID.</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/admin" className="rounded-xl bg-[#1746D1] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#1237a8]">Try again</Link>
          <Link href="/" className="rounded-xl border border-[#CBD5E1] bg-white px-5 py-3 text-sm font-semibold transition hover:bg-slate-50">Back to the site</Link>
        </div>
      </section>
    </main>
  );
}
