import Link from "next/link";
import { Banknote, BriefcaseBusiness, ChevronRight, FileText, MapPin } from "lucide-react";
import CompatibilityBadge from "@/src/components/shared/compatibility-badge";
import { getRecommendedJobs } from "@/src/lib/ai/job-recommendations";
import { formatEmploymentType, formatJobPlace, formatSalary, formatWorkplaceType } from "@/src/lib/hireuo-jobs";

function Message({ title, text, href, action }: { title: string; text: string; href: string; action: string }) {
  return (
    <div className="rounded-2xl border border-dashed border-[#CBD5E1] bg-white px-6 py-10 text-center">
      <span className="mx-auto grid size-12 place-items-center rounded-xl bg-blue-50 text-[#1746D1]"><FileText size={22} aria-hidden="true" /></span>
      <h3 className="mt-4 font-bold text-[#0B1B3D]">{title}</h3>
      <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[#64748B]">{text}</p>
      <Link href={href} className="mt-5 inline-flex rounded-xl bg-[#1746D1] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#1237a8]">{action}</Link>
    </div>
  );
}

export async function RecommendedJobs({
  accountId,
  hasResume,
  preferences,
}: {
  accountId: string;
  hasResume: boolean;
  preferences: Parameters<typeof getRecommendedJobs>[1];
}) {
  const { status, jobs } = await getRecommendedJobs(accountId, preferences);

  if (status === "needs_profile") {
    return hasResume
      ? <Message title="Build your profile from your CV" text="Your CV is uploaded. Let the AI read it in Profile, and jobs that match your work will show here." href="/candidate/profile" action="Go to Profile" />
      : <Message title="Upload your CV to get matched" text="Add your CV, or your skills and experience, and jobs that match your work will show here." href="/candidate/profile" action="Upload CV" />;
  }
  if (!jobs.length) {
    return <Message title="No strong matches yet" text="No open job matches your CV closely enough right now. New jobs are checked each time you visit." href="/candidate/jobs" action="Explore all jobs" />;
  }

  return (
    <ul className="space-y-3">
      {jobs.map((job) => (
        <li key={job.id}>
          <Link href={`/candidate/jobs/${job.slug}`} className="group flex items-center gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs transition hover:border-blue-200 hover:shadow-md sm:p-5">
            <div className="min-w-0 flex-1">
              {job.score !== null
                ? <CompatibilityBadge score={job.score} />
                : <span className="inline-flex rounded-xl border border-blue-100 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-[#1746D1]">Matches your work</span>}
              <h3 className="mt-2.5 break-words font-bold leading-snug text-[#0B1B3D] group-hover:text-[#1746D1]">{job.title}</h3>
              <p className="mt-0.5 break-words text-sm text-[#64748B]">{job.companyName || "Company not disclosed"}</p>
              <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-[13px] text-[#64748B]">
                <span className="inline-flex items-center gap-1.5"><MapPin size={14} className="shrink-0" aria-hidden="true" />{formatJobPlace(job.location)}</span>
                <span className="inline-flex items-center gap-1.5"><Banknote size={14} className="shrink-0" aria-hidden="true" />{formatSalary(job.salaryMin, job.salaryMax, job.salaryCurrency)}</span>
                <span className="inline-flex items-center gap-1.5"><BriefcaseBusiness size={14} className="shrink-0" aria-hidden="true" />{formatWorkplaceType(job.workplaceType)} · {formatEmploymentType(job.employmentType)}</span>
              </p>
            </div>
            <ChevronRight size={20} className="shrink-0 text-[#94A3B8]" aria-hidden="true" />
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function RecommendedJobsLoading() {
  return (
    <div role="status" className="space-y-3">
      <p className="text-sm text-[#64748B]">Finding jobs that match your profile…</p>
      {[0, 1, 2].map((key) => <div key={key} className="skeleton h-36 rounded-2xl" />)}
    </div>
  );
}
