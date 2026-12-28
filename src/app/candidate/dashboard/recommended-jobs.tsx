import Link from "next/link";
import { ChevronRight, FileText, MapPin } from "lucide-react";
import { getRecommendedJobs } from "@/src/lib/ai/job-recommendations";
import { ScoreRing } from "./score-ring";
import { formatEmploymentType, formatJobPlace, formatSalary, formatWorkplaceType } from "@/src/lib/hireuo-jobs";

const MAX_SHOWN = 6;

function Message({ title, text, href, action }: { title: string; text: string; href: string; action: string }) {
  return (
    <div className="px-6 py-12 text-center">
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
    <ul className="divide-y divide-[#E2E8F0]">
      {jobs.slice(0, MAX_SHOWN).map((job) => (
        <li key={job.id}>
          <Link href={`/candidate/jobs/${job.slug}`} className="group flex items-center gap-4 px-5 py-4 transition hover:bg-[#F8FAFF] sm:px-6">
            {job.score !== null && <ScoreRing score={job.score} />}
            <div className="min-w-0 flex-1">
              <h3 className="break-words font-bold leading-snug text-[#0B1B3D] group-hover:text-[#1746D1]">{job.title}</h3>
              <p className="mt-0.5 break-words text-sm text-[#475569]">{job.companyName || "Company not disclosed"}</p>
              <p className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-[#64748B]">
                <span className="inline-flex items-center gap-1"><MapPin size={13} className="shrink-0" aria-hidden="true" />{formatJobPlace(job.location)}</span>
                <span>{formatWorkplaceType(job.workplaceType)}, {formatEmploymentType(job.employmentType).toLowerCase()}</span>
                {(job.salaryMin || job.salaryMax) ? <span className="font-semibold text-[#475569]">{formatSalary(job.salaryMin, job.salaryMax, job.salaryCurrency)}</span> : null}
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
    <div role="status" className="space-y-3 px-5 py-5 sm:px-6">
      <p className="text-sm text-[#64748B]">Finding jobs that match your profile…</p>
      {[0, 1, 2, 3].map((key) => <div key={key} className="skeleton h-20 rounded-xl" />)}
    </div>
  );
}
