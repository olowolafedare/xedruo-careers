import Link from "next/link";
import { Check, ChevronDown, FileText, MapPin, Plus } from "lucide-react";
import { getRecommendedJobs, type RecommendationMatch } from "@/src/lib/ai/job-recommendations";
import { ScoreRing } from "@/src/app/candidate/dashboard/score-ring";
import { formatEmploymentType, formatJobPlace, formatSalary, formatWorkplaceType } from "@/src/lib/hireuo-jobs";

const MAX_SHOWN = 6;
const MAX_SKILLS_SHOWN = 8;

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

function SkillList({ title, skills, found }: { title: string; skills: string[]; found: boolean }) {
  if (!skills.length) return null;
  const Icon = found ? Check : Plus;
  return (
    <div>
      <p className="text-[13px] font-semibold text-[#475569]">{title}</p>
      <ul className="mt-2 flex flex-wrap gap-1.5">
        {skills.slice(0, MAX_SKILLS_SHOWN).map((skill) => (
          <li key={skill} className={`inline-flex max-w-full items-center gap-1 rounded-md px-2 py-1 text-[13px] font-medium ${found ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-800"}`}>
            <Icon size={13} className="shrink-0" aria-hidden="true" /><span className="min-w-0 break-words">{skill}</span>
          </li>
        ))}
        {skills.length > MAX_SKILLS_SHOWN && <li className="px-1 py-1 text-[13px] text-[#64748B]">and {skills.length - MAX_SKILLS_SHOWN} more</li>}
      </ul>
    </div>
  );
}

/** Why the job got its score. The first one starts open, so people find out it is there. */
function MatchDetails({ match, title, open }: { match: RecommendationMatch; title: string; open: boolean }) {
  return (
    <details open={open} className="group/match">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1.5 px-5 text-[13px] font-bold text-[#1746D1] sm:px-6 [&::-webkit-details-marker]:hidden">
        How it matches your CV<span className="sr-only">: {title}</span>
        <ChevronDown size={16} className="transition group-open/match:rotate-180" aria-hidden="true" />
      </summary>
      <div className="space-y-5 px-5 pb-5 pt-1 sm:px-6">
        {match.explanation && <p className="max-w-prose text-sm leading-6 text-[#475569]">{match.explanation}</p>}
        {match.parts.length > 0 && (
          <dl className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
            {match.parts.map(({ label, percent }) => (
              <div key={label}>
                <div className="flex justify-between text-[13px]">
                  <dt className="text-[#475569]">{label}</dt>
                  <dd className="font-bold tabular-nums text-[#0B1B3D]">{percent}%</dd>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100" aria-hidden="true"><div className="h-full rounded-full bg-[#1746D1] dark:bg-[#5C8BFF]" style={{ width: `${percent}%` }} /></div>
              </div>
            ))}
          </dl>
        )}
        <SkillList title="Skills you have for this job" skills={match.matchedSkills} found />
        <SkillList title="Asked for, but not on your CV" skills={match.missingSkills} found={false} />
        {!match.byAi && <p className="text-[13px] leading-5 text-[#64748B]">This is a quick estimate from your profile. It can change once the AI has read the job.</p>}
      </div>
    </details>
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
  const { status, strong, jobs } = await getRecommendedJobs(accountId, preferences);

  if (status === "needs_profile") {
    return hasResume
      ? <Message title="Build your profile from your CV" text="Your CV is uploaded. Let the AI read it in Profile, and jobs that match your work will show here." href="/candidate/profile" action="Go to Profile" />
      : <Message title="Upload your CV to get matched" text="Add your CV, or your skills and experience, and jobs that match your work will show here with a match percentage." href="/candidate/profile" action="Upload CV" />;
  }
  if (!jobs.length) {
    return <Message title="No strong matches yet" text="No open job matches your CV closely enough right now. New jobs are checked each time you visit." href="/candidate/jobs" action="Explore all jobs" />;
  }

  return (
    <>
      {!strong && <p className="border-b border-[#E2E8F0] bg-amber-50 px-5 py-3 text-sm leading-6 text-amber-900 sm:px-6">No open job is a strong match for your CV today. These are the closest ones.</p>}
      <ul className="divide-y divide-[#E2E8F0]">
        {jobs.slice(0, MAX_SHOWN).map((job, index) => (
          <li key={job.id}>
            <Link href={`/candidate/jobs/${job.slug}`} className="group flex items-center gap-4 px-5 pb-2 pt-4 transition hover:bg-[#F8FAFF] sm:px-6">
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
            </Link>
            <MatchDetails match={job.match} title={job.title} open={index === 0} />
          </li>
        ))}
      </ul>
    </>
  );
}

export function RecommendedJobsLoading() {
  return (
    <div role="status" className="space-y-3 px-5 py-5 sm:px-6">
      <p className="text-sm text-[#64748B]">Finding jobs that match your CV…</p>
      {[0, 1, 2, 3].map((key) => <div key={key} className="skeleton h-20 rounded-xl" />)}
    </div>
  );
}
