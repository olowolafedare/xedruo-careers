import Link from "next/link";

import { eq } from "drizzle-orm";

import { RecruitmentSystem } from "@/src/features/applications/recruitment-system-form";
import { getDb } from "@/src/lib/db";
import { orIfMissing } from "@/src/lib/db/missing-table";
import { employerIntegrations } from "@/src/lib/db/schema";
import { requireRecruiter } from "../_lib/context";

const systemNames = { greenhouse: "Greenhouse", lever: "Lever", webhook: "Another system (webhook)" };

export default async function RecruiterSettingsPage() {
  const { company, membership } = await requireRecruiter();
  const [system] = await orIfMissing(
    getDb().select({
      provider: employerIntegrations.provider, board: employerIntegrations.board, endpointUrl: employerIntegrations.endpointUrl,
      importedJobs: employerIntegrations.importedJobs, lastDeliveredAt: employerIntegrations.lastDeliveredAt, lastError: employerIntegrations.lastError,
    }).from(employerIntegrations).where(eq(employerIntegrations.companyId, company.id)).limit(1),
    [],
  );

  return (
    <div className="space-y-7">
      <header>
        <p className="text-xs font-bold uppercase tracking-wider text-[#1746D1]">WORKSPACE</p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-[#0B1B3D]">Settings</h1>
        <p className="mt-1.5 text-sm leading-6 text-[#64748B]">
          Review your organization and workspace access
        </p>
      </header>

      <section className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs sm:p-8">
        <h2 className="font-bold text-[#0B1B3D]">Company workspace</h2>
        <dl className="mt-5 grid gap-5 border-t border-[#E2E8F0] pt-5 sm:grid-cols-2">
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
              Organization
            </dt>
            <dd className="mt-1 text-sm font-bold text-[#0B1B3D]">{company.name}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
              Verification
            </dt>
            <dd className="mt-1 text-sm font-semibold capitalize text-[#0B1B3D]">
              {company.verificationStatus.replaceAll("_", " ")}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
              Your workspace role
            </dt>
            <dd className="mt-1 text-sm font-semibold capitalize text-[#0B1B3D]">
              {membership.role.replaceAll("_", " ")}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
              Company website
            </dt>
            <dd className="mt-1 text-sm font-medium text-[#0B1B3D]">
              {company.website || "Not provided"}
            </dd>
          </div>
        </dl>
        <Link
          href="/recruiter/company"
          className="mt-6 inline-flex rounded-xl bg-[#1746D1] px-5 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-[#1237a8]"
        >
          Edit company profile
        </Link>
      </section>

      <section className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs sm:p-8">
        <h2 className="font-bold text-[#0B1B3D]">Recruitment system</h2>
        <p className="mt-1.5 max-w-2xl text-sm leading-6 text-[#64748B]">
          People apply on Hireuo and you can read every application here. Connect your own system to get a copy there too
        </p>
        {["owner", "admin"].includes(membership.role) ? (
          <RecruitmentSystem
            saved={system ? {
              provider: system.provider,
              name: systemNames[system.provider],
              where: system.board ?? system.endpointUrl ?? "",
              importedJobs: system.importedJobs,
              lastDelivered: system.lastDeliveredAt?.toLocaleString("en", { dateStyle: "medium", timeStyle: "short" }) ?? null,
              lastError: system.lastError,
            } : null}
          />
        ) : (
          <p className="mt-5 border-t border-[#E2E8F0] pt-5 text-sm text-[#475569]">
            {system ? `Connected to ${systemNames[system.provider]}. ` : "Nothing is connected. "}An owner or admin of the company can change this.
          </p>
        )}
      </section>
    </div>
  );
}
