import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq, sql } from "drizzle-orm";
import { ArrowLeft, MapPin, MessageCircle } from "lucide-react";
import { CompanyMark } from "@/src/components/candidate/company-mark";
import { describeStatus } from "@/src/lib/candidate/application-stages";
import { requireUser } from "@/src/lib/auth/require-user";
import { getDb } from "@/src/lib/db";
import { applications, applicationStatusHistory, companies, jobs } from "@/src/lib/db/schema";
import { formatEmploymentType, formatJobLocation } from "@/src/lib/hireuo-jobs";

export const instant = false;

export default async function CandidateApplicationDetailPage({ params }: { params: Promise<{ applicationId: string }> }) {
  const [{ applicationId }, { account }] = await Promise.all([params, requireUser("/candidate/applications")]);
  const db = getDb();
  const [application] = await db.select({
    id: applications.id, status: applications.status, appliedAt: applications.submittedAt,
    title: jobs.title, slug: jobs.slug, location: jobs.location,
    employmentType: jobs.employmentType, workplaceType: jobs.workplaceType,
    logoUrl: jobs.logoUrl,
    companyName: sql<string | null>`COALESCE(${jobs.companyName}, ${companies.name})`,
  }).from(applications)
    .innerJoin(jobs, eq(applications.jobId, jobs.id))
    .leftJoin(companies, eq(jobs.companyId, companies.id))
    .where(and(eq(applications.id, applicationId), eq(applications.candidateAccountId, account.id)))
    .limit(1);
  if (!application) notFound();

  const history = await db.select({
    id: applicationStatusHistory.id, status: applicationStatusHistory.newStatus,
    note: applicationStatusHistory.note, createdAt: applicationStatusHistory.createdAt,
  }).from(applicationStatusHistory)
    .where(eq(applicationStatusHistory.applicationId, application.id))
    .orderBy(desc(applicationStatusHistory.createdAt));

  return <div className="mx-auto max-w-3xl space-y-6">
    <Link href="/candidate/applications" className="inline-flex items-center gap-2 text-sm font-semibold text-[#1746D1] hover:underline"><ArrowLeft size={16}/>Back to My jobs</Link>
    <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5 sm:p-8">
      <div className="flex items-start gap-4">
        <CompanyMark name={application.companyName} logoUrl={application.logoUrl} />
        <div className="min-w-0 flex-1">
          <h1 className="break-words text-2xl font-extrabold text-[#0B1B3D]">{application.title}</h1>
          <p className="mt-1 text-sm text-[#64748B]">{application.companyName || "Company not disclosed"}</p>
          <div className="mt-3 flex flex-wrap gap-3 text-xs text-[#64748B]">
            <span className="inline-flex items-center gap-1"><MapPin size={13}/>{formatJobLocation({location:application.location,workplace_type:application.workplaceType})}</span>
            <span>{formatEmploymentType(application.employmentType)}</span>
            <span>Applied {application.appliedAt.toLocaleDateString("en",{dateStyle:"medium"})}</span>
          </div>
        </div>
      </div>
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] pt-5">
        <span className="rounded-full bg-blue-50 px-3 py-1.5 text-sm font-semibold text-[#1746D1]">{describeStatus(application.status).label}</span>
        <Link href="/candidate/messages" className="inline-flex items-center gap-2 rounded-xl bg-[#1746D1] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#1237a8]"><MessageCircle size={16}/>Messages</Link>
      </div>
    </section>
    {describeStatus(application.status).next && <p className="rounded-2xl bg-blue-50 px-5 py-4 text-sm font-semibold leading-6 text-[#0B1B3D]">{describeStatus(application.status).next}</p>}
    <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5 sm:p-8">
      <h2 className="text-lg font-bold text-[#0B1B3D]">Application timeline</h2>
      <ol className="mt-5 space-y-4 border-l border-blue-100 pl-5">
        <li><p className="font-semibold text-[#0B1B3D]">Application submitted</p><p className="mt-1 text-xs text-[#64748B]">{application.appliedAt.toLocaleString("en",{dateStyle:"medium",timeStyle:"short"})}</p></li>
        {history.map((item)=><li key={item.id}><p className="font-semibold text-[#0B1B3D]">{describeStatus(item.status).label}</p>{item.note && <p className="mt-1 text-sm text-[#64748B]">{item.note}</p>}<p className="mt-1 text-xs text-[#64748B]">{item.createdAt.toLocaleString("en",{dateStyle:"medium",timeStyle:"short"})}</p></li>)}
      </ol>
    </section>
    <Link href={`/candidate/jobs/${application.slug}`} className="inline-flex text-sm font-semibold text-[#1746D1] hover:underline">View original job posting</Link>
  </div>;
}
