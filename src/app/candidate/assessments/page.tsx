import Link from "next/link";
import { CheckCircle2, ChevronRight, ClipboardCheck, FileText, Timer } from "lucide-react";
import { and, desc, eq, sql } from "drizzle-orm";

import { CompanyMark } from "@/src/components/candidate/company-mark";
import { EmptyState } from "@/src/components/candidate/empty-state";
import { PageHeader } from "@/src/components/candidate/page-header";
import { requireUser } from "@/src/lib/auth/require-user";
import { getDb } from "@/src/lib/db";
import { applications, companies, jobs } from "@/src/lib/db/schema";

const guidance = [
  {
    icon: FileText,
    title: "Read the instructions",
    text: "Check the format, time limit, and materials allowed before you begin.",
  },
  {
    icon: Timer,
    title: "Choose a quiet moment",
    text: "Give yourself enough uninterrupted time to focus on the task.",
  },
  {
    icon: CheckCircle2,
    title: "Review before submitting",
    text: "Take a moment to check your work and make sure you answered each part.",
  },
];

export default async function AssessmentsPage() {
  const { account } = await requireUser("/candidate/assessments");
  const rows = await getDb()
    .select({
      id: applications.id,
      title: jobs.title,
      logoUrl: jobs.logoUrl,
      companyName: sql<string | null>`COALESCE(${jobs.companyName}, ${companies.name})`,
    })
    .from(applications)
    .innerJoin(jobs, eq(applications.jobId, jobs.id))
    .leftJoin(companies, eq(jobs.companyId, companies.id))
    .where(and(eq(applications.candidateAccountId, account.id), eq(applications.status, "assessment")))
    .orderBy(desc(applications.updatedAt));

  return (
    <div className="space-y-6">
      <PageHeader title="Assessments">Skills tests that employers ask you to take</PageHeader>
      {rows.length ? (
        <section className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white">
          <ul className="divide-y divide-[#E2E8F0]">
            {rows.map((row) => (
              <li key={row.id}>
                <Link href={`/candidate/applications/${row.id}`} className="group flex items-center gap-3.5 p-4 transition hover:bg-[#F8FAFF] sm:p-5">
                  <CompanyMark name={row.companyName} logoUrl={row.logoUrl} />
                  <div className="min-w-0 flex-1">
                    <h2 className="break-words text-[17px] font-bold leading-snug text-[#0B1B3D] group-hover:text-[#1746D1]">{row.title}</h2>
                    <p className="mt-0.5 break-words text-sm text-[#475569]">{row.companyName || "Company not disclosed"}</p>
                  </div>
                  <ChevronRight size={20} className="shrink-0 text-[#94A3B8]" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
          <p className="border-t border-[#E2E8F0] bg-[#F8FAFF] px-4 py-3 text-sm leading-6 text-[#475569] sm:px-5">Employers send the test and its instructions in <Link href="/candidate/messages" className="font-bold text-[#1746D1] underline">Messages</Link>.</p>
        </section>
      ) : (
        <EmptyState icon={ClipboardCheck} title="No assessments right now" description="When an employer moves you to the assessment stage, the job will show here." action="See my jobs" href="/candidate/applications" />
      )}
      <section>
        <h2 className="text-lg font-bold tracking-tight text-[#0B1B3D]">Before you start a test</h2>
        <ul className="mt-3 divide-y divide-[#E2E8F0] rounded-2xl border border-[#E2E8F0] bg-white px-4 sm:px-5">
          {guidance.map(({ icon: Icon, title, text }) => (
            <li key={title} className="flex gap-3.5 py-4">
              <Icon size={20} className="mt-0.5 shrink-0 text-[#1746D1]" aria-hidden="true" />
              <div>
                <h3 className="text-[15px] font-bold text-[#0B1B3D]">{title}</h3>
                <p className="mt-0.5 text-sm leading-6 text-[#64748B]">{text}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
