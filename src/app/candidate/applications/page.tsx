export const instant = false;

import Link from "next/link";
import { BriefcaseBusiness, ChevronRight, MessageSquare } from "lucide-react";
import { and, count, desc, eq, isNull, sql } from "drizzle-orm";

import { CompanyMark } from "@/src/components/candidate/company-mark";
import { EmptyState } from "@/src/components/candidate/empty-state";
import { PageHeader } from "@/src/components/candidate/page-header";
import { requireUser } from "@/src/lib/auth/require-user";
import { APPLICATION_STAGES, describeStatus, getStageIndex } from "@/src/lib/candidate/application-stages";
import { getDb } from "@/src/lib/db";
import { applications, companies, jobs, messages } from "@/src/lib/db/schema";
import { formatEmploymentType, formatJobPlace, formatWorkplaceType } from "@/src/lib/hireuo-jobs";

const formatDay = (date: Date) => date.toLocaleDateString("en", { dateStyle: "medium" });

/** The four stops from applying to an offer, filled up to where this application is. */
function StageTrack({ current }: { current: number }) {
  return (
    <ol className="grid grid-cols-4" aria-label="Progress">
      {APPLICATION_STAGES.map(({ label }, index) => {
        const reached = index <= current;
        return (
          <li key={label} aria-current={index === current ? "step" : undefined} className="relative flex flex-col items-center text-center">
            {index > 0 && <span aria-hidden="true" className={`absolute right-1/2 top-[7px] h-0.5 w-full ${reached ? "bg-[#1746D1] dark:bg-[#5C8BFF]" : "bg-[#E2E8F0]"}`} />}
            <span aria-hidden="true" className={`relative z-[1] size-4 rounded-full ${reached ? "bg-[#1746D1] dark:bg-[#5C8BFF]" : "bg-[#E2E8F0]"} ${index === current ? "ring-4 ring-blue-100 dark:ring-[#22396a]" : ""}`} />
            <span className={`mt-2 text-[13px] ${index === current ? "font-bold text-[#0B1B3D]" : "font-medium text-[#64748B]"}`}>{label}</span>
          </li>
        );
      })}
    </ol>
  );
}

export default async function ApplicationsPage() {
  const { account } = await requireUser("/candidate/applications");
  const db = getDb();
  const [rows, [unread]] = await Promise.all([
    db
      .select({
        id: applications.id,
        status: applications.status,
        appliedAt: applications.submittedAt,
        updatedAt: applications.updatedAt,
        title: jobs.title,
        location: jobs.location,
        employmentType: jobs.employmentType,
        workplaceType: jobs.workplaceType,
        logoUrl: jobs.logoUrl,
        companyName: sql<string | null>`COALESCE(${jobs.companyName}, ${companies.name})`,
      })
      .from(applications)
      .innerJoin(jobs, eq(applications.jobId, jobs.id))
      .leftJoin(companies, eq(jobs.companyId, companies.id))
      .where(eq(applications.candidateAccountId, account.id))
      .orderBy(desc(applications.updatedAt)),
    db.select({ total: count() }).from(messages).where(and(eq(messages.recipientAccountId, account.id), isNull(messages.readAt))),
  ]);

  const list = rows.map((row) => ({ ...row, stage: getStageIndex(row.status), ...describeStatus(row.status) }));
  const active = list.filter(({ stage }) => stage >= 0);
  const ended = list.filter(({ stage }) => stage < 0);
  const unreadTotal = unread?.total ?? 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="My jobs"
        action={
          <Link href="/candidate/messages" className="relative inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl border border-[#CBD5E1] bg-white px-3.5 text-sm font-bold text-[#0B1B3D] transition hover:bg-slate-50">
            <MessageSquare size={17} aria-hidden="true" />Messages
            {unreadTotal > 0 && <span className="min-w-5 rounded-md bg-[#1746D1] px-1.5 text-center text-xs leading-5 tabular-nums text-white">{unreadTotal > 99 ? "99+" : unreadTotal}<span className="sr-only"> new</span></span>}
          </Link>
        }
      >
        {list.length ? `${active.length} in progress${ended.length ? `, ${ended.length} ended` : ""}` : "Every job you apply for, and where it stands"}
      </PageHeader>

      {!list.length && <EmptyState icon={BriefcaseBusiness} title="No applications yet" description="Apply for a job and follow it here, from application to offer." action="Find jobs" href="/candidate/jobs" />}

      {active.length > 0 && (
        <ul className="space-y-3">
          {active.map((application) => (
            <li key={application.id}>
              <Link href={`/candidate/applications/${application.id}`} className="group block overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white transition hover:border-blue-200">
                <div className="flex items-start gap-3.5 p-4 sm:p-5">
                  <CompanyMark name={application.companyName} logoUrl={application.logoUrl} />
                  <div className="min-w-0 flex-1">
                    <h2 className="break-words text-[17px] font-bold leading-snug text-[#0B1B3D] group-hover:text-[#1746D1]">{application.title}</h2>
                    <p className="mt-0.5 break-words text-sm text-[#475569]">{application.companyName || "Company not disclosed"}</p>
                    <p className="mt-1.5 text-[13px] leading-5 text-[#64748B]">{application.workplaceType === "remote" ? "Remote" : `${formatJobPlace(application.location)}, ${formatWorkplaceType(application.workplaceType).toLowerCase()}`}, {formatEmploymentType(application.employmentType).toLowerCase()}</p>
                  </div>
                  <ChevronRight size={20} className="mt-0.5 shrink-0 text-[#94A3B8]" aria-hidden="true" />
                </div>
                <div className="px-2 pb-5 sm:px-5"><StageTrack current={application.stage} /></div>
                <div className="border-t border-[#E2E8F0] bg-[#F8FAFF] px-4 py-3 sm:px-5">
                  <p className="text-sm leading-6 text-[#475569]"><span className="font-bold text-[#0B1B3D]">{application.label}.</span> {application.next}</p>
                  <p className="mt-0.5 text-[13px] text-[#64748B]">Applied {formatDay(application.appliedAt)}</p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {ended.length > 0 && (
        <section>
          <h2 className="text-lg font-bold tracking-tight text-[#0B1B3D]">Ended</h2>
          <ul className="mt-3 divide-y divide-[#E2E8F0] overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white">
            {ended.map((application) => (
              <li key={application.id}>
                <Link href={`/candidate/applications/${application.id}`} className="flex items-center gap-3 px-4 py-3.5 transition hover:bg-[#F8FAFF] sm:px-5">
                  <div className="min-w-0 flex-1">
                    <h3 className="break-words text-[15px] font-semibold text-[#0B1B3D]">{application.title}</h3>
                    <p className="mt-0.5 break-words text-[13px] text-[#64748B]">{application.companyName || "Company not disclosed"}, applied {formatDay(application.appliedAt)}</p>
                  </div>
                  <span className="shrink-0 rounded-md bg-slate-100 px-2 py-1 text-[13px] font-semibold text-slate-600">{application.label}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
