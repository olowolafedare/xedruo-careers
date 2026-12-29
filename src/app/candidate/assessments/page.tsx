import { CheckCircle2, ClipboardCheck, FileText, Timer } from "lucide-react";
import { and, desc, eq, sql } from "drizzle-orm";

import { EmptyState } from "@/src/components/candidate/empty-state";
import { BoxGrid, JobBox } from "@/src/components/candidate/job-box";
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
    <div className="space-y-4">
      <PageHeader title="Assessments">{rows.length ? `${rows.length} to take, sent in Messages` : "Skills tests that employers ask you to take"}</PageHeader>
      {rows.length ? (
        <BoxGrid label="Your assessments">
          {rows.map((row) => (
            <JobBox key={row.id} href="/candidate/messages" title={row.title} logoUrl={row.logoUrl} lines={[row.companyName || "Company not disclosed"]} status="See Messages" />
          ))}
        </BoxGrid>
      ) : (
        <EmptyState icon={ClipboardCheck} title="No assessments right now" description="When an employer moves you to the assessment stage, the job will show here." action="See my jobs" href="/candidate/applications" />
      )}
      <section className="pt-3">
        <h2 className="text-lg font-bold tracking-tight text-[#0B1B3D]">Before you start a test</h2>
        <ul className="mt-3 divide-y divide-[#E2E8F0] rounded-[22px] bg-white px-4 sm:px-5">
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
