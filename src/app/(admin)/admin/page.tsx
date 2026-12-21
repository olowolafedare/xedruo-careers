import { connection } from "next/server";
import { count, eq } from "drizzle-orm";
import { getDb } from "../../../lib/db";
import {
  applications,
  candidateProfiles,
  companies,
  countries,
  jobProviders,
  jobs,
} from "../../../lib/db/schema";
import { whatjobsConfig } from "../../../lib/integrations/whatjobs/config";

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

  const allCountries = await db
    .select({
      id: countries.id,
      name: countries.name,
      code: countries.code,
      isActive: countries.isActive,
    })
    .from(countries)
    .where(eq(countries.isActive, true))
    .orderBy(countries.name);

  const countryConfigs = allCountries.map(country => {
    const config = whatjobsConfig.getCountryConfig(country.code);
    const jobCountByCountry = whatjobsProviderRow
      ? 0
      : 0;
    return {
      countryCode: config.countryCode,
      countryName: country.name,
      publisherId: config.publisherId,
      isConfigured: config.isConfigured,
      isEnabled: config.isEnabled && whatjobsProviderRow !== undefined,
      lastSyncedAt: whatjobsProviderRow?.lastSyncedAt ?? null,
      jobCount: 0,
    };
  });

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

  const formattedPublisherId = (publisherId: string | null) => {
    if (!publisherId) return "Not configured";
    return publisherId.length > 4
      ? `***-${publisherId.slice(-4)}`
      : "***";
  };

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
              Set WHATJOBS_PUBLISHER_ID_CA and other country-specific
              environment variables to enable.
            </p>
          )}
        </div>

        <section className="mt-8">
          <h3 className="text-sm font-bold uppercase tracking-wider text-[#64748B] mb-3">
            Country Publisher Configuration
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-xs font-bold uppercase tracking-wider text-[#64748B]">
                  <th className="pb-3">Country</th>
                  <th className="pb-3">Code</th>
                  <th className="pb-3">Publisher ID</th>
                  <th className="pb-3">Configured</th>
                  <th className="pb-3">Enabled</th>
                  <th className="pb-3">Jobs Synced</th>
                </tr>
              </thead>
              <tbody>
                {countryConfigs.map(cfg => (
                  <tr
                    key={cfg.countryCode}
                    className="border-b border-[#F2F4F8] text-sm"
                  >
                    <td className="py-3 text-[#0B1B3D] font-medium">
                      {cfg.countryName}
                    </td>
                    <td className="py-3 text-[#64748B]">{cfg.countryCode}</td>
                    <td className="py-3 text-[#64748B]">
                      {formattedPublisherId(cfg.publisherId)}
                    </td>
                    <td className="py-3">
                      {cfg.isConfigured ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">
                          Yes
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-700">
                          No
                        </span>
                      )}
                    </td>
                    <td className="py-3">
                      {cfg.isEnabled ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">
                          Yes
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-700">
                          No
                        </span>
                      )}
                    </td>
                    <td className="py-3 text-[#64748B]">{cfg.jobCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {countryConfigs.length === 0 && (
            <p className="text-sm text-[#64748B]">No active countries found.</p>
          )}
          {countryConfigs.some(c => !c.isConfigured) && (
            <p className="mt-3 text-xs text-[#B45309]">
              Some countries do not have a WhatJobs publisher ID configured.
              Set the corresponding WHATJOBS_PUBLISHER_ID_&lt;country-code&gt; environment
              variable for each country you want to support.
            </p>
          )}
        </section>
      </section>
    </div>
  );
}
