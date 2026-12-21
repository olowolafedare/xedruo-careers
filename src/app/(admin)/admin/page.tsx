import { connection } from "next/server";
import { count, eq } from "drizzle-orm";
import { getDb } from "../../../lib/db";
import {
  applications,
  candidateProfiles,
  companies,
  jobProviders,
  jobs,
} from "../../../lib/db/schema";
import { getProvider } from "../../../lib/job-providers";

export default async function AdminPage() {
  await connection();

  const db = getDb();

  const [
    [companyCount],
    [jobCount],
    [applicationCount],
    [candidateCount],
    [whatjobsProvider],
  ] = await Promise.all([
    db.select({ total: count() }).from(companies),
    db.select({ total: count() }).from(jobs),
    db.select({ total: count() }).from(applications),
    db.select({ total: count() }).from(candidateProfiles),
    db
      .select()
      .from(jobProviders)
      .where(eq(jobProviders.slug, "whatjobs"))
      .limit(1),
  ]);

  const whatjobsProviderRow = (whatjobsProvider as unknown as Array<{
    id: string;
    lastSyncedAt: Date | null;
    syncFrequencyHours: number;
  }>)[0];
  const whatjobsJobCount = whatjobsProviderRow
    ? (
        await db
          .select({ total: count() })
          .from(jobs)
          .where(eq(jobs.providerId, whatjobsProviderRow.id))
      )[0]?.total ?? 0
    : 0;

  const metrics = [
    {
      label: "Companies",
      value: companyCount.total,
      detail: "Companies registered on Xedruo Career",
    },
    {
      label: "Job postings",
      value: jobCount.total,
      detail: "Including drafts and closed roles",
    },
    {
      label: "Applications",
      value: applicationCount.total,
      detail: "Applications across the platform",
    },
    {
      label: "Candidate profiles",
      value: candidateCount.total,
      detail: "Profiles created by candidates",
    },
    {
      label: "WhatJobs jobs",
      value: whatjobsJobCount,
      detail: whatjobsProviderRow ? "Synced from WhatJobs FeedAPI" : "Not configured",
    },
  ];

  return (
    <div className="space-y-8">
      <header>
        <p className="text-xs font-bold uppercase tracking-wider text-[#1746D1]">
          Staff portal
        </p>
        <h1 className="mt-2 text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0B1B3D]">
          Platform overview
        </h1>
        <p className="mt-2 text-sm leading-6 text-[#64748B]">
          A live snapshot of activity across Xedruo Career
        </p>
      </header>

      <section
        aria-label="Platform totals"
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        {metrics.map(({ label, value, detail }) => (
          <article
            key={label}
            className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs"
          >
            <p className="text-xs font-bold uppercase tracking-wider text-[#64748B]">{label}</p>
            <p className="mt-3 text-3xl font-extrabold tracking-tight text-[#0B1B3D]">
              {value.toLocaleString()}
            </p>
            <p className="mt-2 text-xs leading-5 text-[#64748B]">
              {detail}
            </p>
          </article>
        ))}
      </section>

      <section className="rounded-2xl border border-blue-100 bg-[#F2F6FE] p-6 text-[#0B1B3D]">
        <h2 className="font-bold text-[#0B1B3D]">Staff access is restricted</h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-[#64748B]">
          Only staff members with verified roles can view and manage platform data.
        </p>
      </section>

      <section className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-bold text-[#0B1B3D]">WhatJobs FeedAPI</h2>
          {whatjobsProviderRow ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
              Active
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700">
              Not configured
            </span>
          )}
        </div>
        <p className="text-sm leading-6 text-[#64748B] mb-4">
          Jobs are synced from the WhatJobs FeedAPI and appear in public job
          listings. Applications redirect to WhatJobs with tracking parameters.
        </p>
        <div className="flex gap-3">
          {whatjobsProviderRow ? (
            <>
              <p className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
                Last synced
              </p>
              <p className="text-sm text-[#0B1B3D]">
                {whatjobsProviderRow.lastSyncedAt
                  ? new Date(whatjobsProviderRow.lastSyncedAt).toLocaleDateString()
                  : "Never"}
              </p>
              <p className="text-xs font-bold uppercase tracking-wider text-[#64748B] ml-4">
                Sync frequency
              </p>
              <p className="text-sm text-[#0B1B3D]">
                Every {whatjobsProviderRow.syncFrequencyHours} hours
              </p>
            </>
          ) : (
            <p className="text-sm text-[#64748B]">
              Set WHATJOBS_PUBLISHER_ID in environment variables to enable.
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
