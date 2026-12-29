import type { Metadata } from "next";

import { VerificationPage } from "@/src/features/verification/verification-page";
import { requireRecruiter } from "../_lib/context";

export const metadata: Metadata = { title: "Verification" };

export default async function RecruiterVerificationPage({ searchParams }: { searchParams: Promise<{ payment?: string | string[] }> }) {
  const [{ payment }, { company, membership, account, user }] = await Promise.all([searchParams, requireRecruiter()]);
  if (!["owner", "admin"].includes(membership.role)) {
    return (
      <section className="rounded-2xl border border-[#E2E8F0] bg-white p-7">
        <h1 className="text-2xl font-extrabold tracking-tight text-[#0B1B3D]">Verification</h1>
        <p className="mt-2 text-sm leading-6 text-[#64748B]">Only an owner or admin of {company.name} can ask for the badge.</p>
      </section>
    );
  }
  return <VerificationPage subject={{ companyId: company.id }} name={company.name} hasEmail={Boolean(account.email ?? user.email)} payment={typeof payment === "string" ? payment : ""} />;
}
