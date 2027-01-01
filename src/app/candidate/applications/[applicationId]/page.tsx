import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq, sql } from "drizzle-orm";
import { ArrowLeft, Download, MapPin, MessageCircle } from "lucide-react";
import { CompanyMark } from "@/src/components/candidate/company-mark";
import { describeStatus } from "@/src/lib/candidate/application-stages";
import { describeDelivery } from "@/src/lib/applications/delivery-text";
import { getJobState } from "@/src/lib/applications/job-state";
import { getApplicationSummary } from "@/src/lib/applications/summary";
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
    logoUrl: jobs.logoUrl, coverLetter: applications.coverLetter,
    jobStatus: jobs.status, publishedAt: jobs.publishedAt, expiresAt: jobs.expiresAt, applicationDeadline: jobs.applicationDeadline,
    companyName: sql<string | null>`COALESCE(${jobs.companyName}, ${companies.name})`,
  }).from(applications)
    .innerJoin(jobs, eq(applications.jobId, jobs.id))
    .leftJoin(companies, eq(jobs.companyId, companies.id))
    .where(and(eq(applications.id, applicationId), eq(applications.candidateAccountId, account.id)))
    .limit(1);
  if (!application) notFound();

  const summary = await getApplicationSummary(application.id);
  const { submission, documents } = summary;
  const employer = submission?.employerName ?? application.companyName ?? "the employer";
  const inWorkspace = !summary.delivery?.target.only;
  const delivery = describeDelivery({ status: summary.delivery?.status ?? null, inWorkspace, employer });
  // Until the employer reacts, the delivery box below says all there is to say.
  const next = submission && application.status === "submitted" ? null : describeStatus(application.status).next;
  const jobState = getJobState({ ...application, status: application.jobStatus });
  const jobStateText = { open: "Still open for applications", closed: "Closed for new applications", paused: "Paused by the employer", hidden: "No longer on Hireuo" }[jobState];
  const details = submission ? [["Name", submission.fullName], ["Email", submission.email], ["Phone", submission.phone], ["Location", submission.location], ["LinkedIn", submission.linkedinUrl], ["Portfolio", submission.portfolioUrl]].filter(([, value]) => value) : [];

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
            {submission && <span>Reference <span className="font-semibold text-[#0B1B3D]">{submission.reference}</span></span>}
            <span>Applied {application.appliedAt.toLocaleDateString("en",{dateStyle:"medium"})}</span>
          </div>
        </div>
      </div>
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] pt-5">
        <span className="rounded-full bg-blue-50 px-3 py-1.5 text-sm font-semibold text-[#1746D1]">{describeStatus(application.status).label}</span>
        {inWorkspace && <Link href="/candidate/messages" className="inline-flex items-center gap-2 rounded-xl bg-[#1746D1] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#1237a8]"><MessageCircle size={16}/>Messages</Link>}
      </div>
    </section>
    {next && <p className="rounded-2xl bg-blue-50 px-5 py-4 text-sm font-semibold leading-6 text-[#0B1B3D]">{next}</p>}
    {submission && <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5 sm:p-8">
      <h2 className="flex items-center gap-2.5 text-lg font-bold text-[#0B1B3D]"><span aria-hidden="true" className={`size-2.5 shrink-0 rounded-full ${{ good: "bg-emerald-600", waiting: "bg-amber-500", bad: "bg-red-600" }[delivery.tone]}`} />{delivery.title}</h2>
      <p className="mt-1.5 break-words text-sm leading-6 text-[#475569]">{delivery.text}</p>
    </section>}
    <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5 sm:p-8">
      <h2 className="text-lg font-bold text-[#0B1B3D]">Application timeline</h2>
      <ol className="mt-5 space-y-4 border-l border-blue-100 pl-5">
        <li><p className="font-semibold text-[#0B1B3D]">Application submitted</p><p className="mt-1 text-xs text-[#64748B]">{application.appliedAt.toLocaleString("en",{dateStyle:"medium",timeStyle:"short"})}</p></li>
        {summary.delivery?.deliveredAt && <li><p className="font-semibold text-[#0B1B3D]">Sent to {employer}</p><p className="mt-1 text-xs text-[#64748B]">{summary.delivery.deliveredAt.toLocaleString("en",{dateStyle:"medium",timeStyle:"short"})}</p></li>}
        {history.filter((item, index)=>item.status!=="submitted" || index<history.length-1).reverse().map((item)=><li key={item.id}><p className="font-semibold text-[#0B1B3D]">{describeStatus(item.status).label}</p>{item.note && <p className="mt-1 text-sm text-[#64748B]">{item.note}</p>}<p className="mt-1 text-xs text-[#64748B]">{item.createdAt.toLocaleString("en",{dateStyle:"medium",timeStyle:"short"})}</p></li>)}
      </ol>
    </section>
    {submission && <section className="space-y-6 rounded-2xl border border-[#E2E8F0] bg-white p-5 sm:p-8">
      <h2 className="text-lg font-bold text-[#0B1B3D]">What you sent</h2>
      {documents.length > 0 && <ul className="divide-y divide-[#E2E8F0]">{documents.map((document)=><li key={`${document.id}-${document.label}`} className="flex items-center justify-between gap-4 border-[#E2E8F0] py-3 first:pt-0">
        <div className="min-w-0"><p className="text-[13px] text-[#64748B]">{document.label}</p><p className="break-words text-[15px] font-semibold text-[#0B1B3D]">{document.name}</p></div>
        <a href={`/api/v1/candidate/documents/${document.id}/download`} className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl border border-[#CBD5E1] bg-white px-4 text-sm font-semibold text-[#0B1B3D] hover:bg-slate-50"><Download size={15} aria-hidden="true"/>Download</a>
      </li>)}</ul>}
      <dl className="grid gap-4 text-sm sm:grid-cols-2">{details.map(([label,value])=><div key={label} className="min-w-0"><dt className="text-[#64748B]">{label}</dt><dd className="mt-0.5 break-words font-semibold text-[#0B1B3D]">{value}</dd></div>)}</dl>
      {application.coverLetter && <div><h3 className="text-sm font-bold text-[#0B1B3D]">Cover letter</h3><p className="mt-1.5 max-w-[70ch] whitespace-pre-wrap break-words text-sm leading-6 text-[#475569]">{application.coverLetter}</p></div>}
      {submission.answers.filter(({type})=>type!=="file").map((answer)=><div key={answer.key}><h3 className="break-words text-sm font-bold text-[#0B1B3D]">{answer.question}</h3><p className="mt-1 whitespace-pre-wrap break-words text-sm leading-6 text-[#475569]">{answer.text}</p></div>)}
    </section>}
    <p className="text-sm text-[#64748B]">{jobStateText}.{jobState !== "hidden" && <> <Link href={`/candidate/jobs/${application.slug}`} className="font-semibold text-[#1746D1] hover:underline">See the job</Link></>}</p>
  </div>;
}
