import Link from "next/link";
import { ArrowRight, BriefcaseBusiness, Bookmark, CalendarDays, ClipboardCheck, MapPin, UserRound, FileText } from "lucide-react";
import { and, count, desc, eq, gt, ilike, or } from "drizzle-orm";
import { requireUser } from "@/src/lib/auth/require-user";
import { getDb } from "@/src/lib/db";
import { applications, candidateDocuments, candidateProfiles, companies, interviews, jobs, savedJobs } from "@/src/lib/db/schema";
import { Avatar } from "@/src/components/shared/avatar";

export const instant = false;

export default async function CandidateDashboardPage() {
  const { account } = await requireUser("/candidate/dashboard");
  const db = getDb();
  const now = new Date();

  const [profileRows, applicationRows, savedRows, interviewRows, assessmentRows, resumeRows] = await Promise.all([
    db.select({
      onboardingCompleted: candidateProfiles.onboardingCompleted,
      state: candidateProfiles.state,
      country: candidateProfiles.country,
      workplacePreference: candidateProfiles.workplacePreference,
      fullName: candidateProfiles.fullName,
    }).from(candidateProfiles).where(eq(candidateProfiles.accountId, account.id)).limit(1),
    db.select({ total: count() }).from(applications).where(eq(applications.candidateAccountId, account.id)),
    db.select({ total: count() }).from(savedJobs).where(eq(savedJobs.accountId, account.id)),
    db.select({ total: count() }).from(interviews).innerJoin(applications, eq(interviews.applicationId, applications.id)).where(and(eq(applications.candidateAccountId, account.id), eq(interviews.status, "scheduled"), gt(interviews.startsAt, now))),
    db.select({ total: count() }).from(applications).where(and(eq(applications.candidateAccountId, account.id), eq(applications.status, "assessment"))),
    db.select({ id: candidateDocuments.id }).from(candidateDocuments).where(and(eq(candidateDocuments.accountId, account.id), eq(candidateDocuments.documentType, "resume"))).limit(1),
  ]);
  const profile = profileRows[0];
    const locationConditions = [profile?.state, profile?.country].filter((value): value is string => Boolean(value?.trim())).map((value) => ilike(jobs.location, `%${value.replace(/[\\%_]/g, "\\$&")}%`));
    const recommendationConditions = [eq(jobs.status, "published"), gt(jobs.expiresAt, now)];
    if (locationConditions.length) recommendationConditions.push(or(...locationConditions)!);
    if (["remote", "hybrid", "onsite"].includes(profile?.workplacePreference ?? "")) recommendationConditions.push(eq(jobs.workplaceType, profile!.workplacePreference as "remote" | "hybrid" | "onsite"));
    let jobsRows = await db.select({ id: jobs.id, slug: jobs.slug, title: jobs.title, location: jobs.location, workplaceType: jobs.workplaceType, employmentType: jobs.employmentType, experienceLevel: jobs.experienceLevel, companyName: companies.name, createdAt: jobs.createdAt }).from(jobs).innerJoin(companies, eq(jobs.companyId, companies.id)).where(and(...recommendationConditions)).orderBy(desc(jobs.createdAt)).limit(8);
    if (!jobsRows.length && recommendationConditions.length > 2) jobsRows = await db.select({ id: jobs.id, slug: jobs.slug, title: jobs.title, location: jobs.location, workplaceType: jobs.workplaceType, employmentType: jobs.employmentType, experienceLevel: jobs.experienceLevel, companyName: companies.name, createdAt: jobs.createdAt }).from(jobs).innerJoin(companies, eq(jobs.companyId, companies.id)).where(and(eq(jobs.status, "published"), gt(jobs.expiresAt, now))).orderBy(desc(jobs.createdAt)).limit(8);
  const values = { profile, applicationsCount: applicationRows, savedCount: savedRows, interviewsCount: interviewRows, assessmentsCount: assessmentRows, hasResume: resumeRows.length > 0, jobsRows };

  const stats = [
    { label: "Applications", value: values.applicationsCount[0]?.total ?? 0, href: "/candidate/applications", icon: BriefcaseBusiness },
    { label: "Saved jobs", value: values.savedCount[0]?.total ?? 0, href: "/candidate/saved-jobs", icon: Bookmark },
    { label: "Upcoming interviews", value: values.interviewsCount[0]?.total ?? 0, href: "/candidate/interviews", icon: CalendarDays },
    { label: "Pending assessments", value: values.assessmentsCount[0]?.total ?? 0, href: "/candidate/assessments", icon: ClipboardCheck },
  ];

  return <div className="space-y-8">
    <header className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
      <div className="flex items-center gap-4">
        <Avatar src={null} name={values.profile?.fullName || undefined} size="xl" />
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#1746D1]">YOUR CAREER WORKSPACE</p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-[#0B1B3D] sm:text-4xl">Welcome{values.profile?.fullName ? `, ${values.profile.fullName.split(" ")[0]}` : ""}</h1>
          <p className="mt-2 text-sm text-[#64748B]">Your job recommendations and application progress.</p>
        </div>
      </div>
      <Link href="/candidate/jobs" className="inline-flex items-center justify-center gap-2 self-start rounded-xl bg-[#1746D1] px-5 py-3 text-sm font-bold text-white hover:bg-[#1237a8]">Explore jobs <ArrowRight size={16}/></Link>
    </header>

    <section aria-label="Recruitment activity" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {stats.map(({label,value,href,icon:Icon})=><Link key={label} href={href} className="flex items-center gap-4 rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs hover:border-blue-200">
        <span className="grid size-11 place-items-center rounded-xl bg-blue-50 text-[#1746D1]"><Icon size={20}/></span>
        <span><span className="block text-xs font-semibold uppercase tracking-wider text-[#64748B]">{label}</span><span className="mt-1 block text-2xl font-black text-[#0B1B3D]">{value}</span></span>
      </Link>)}
    </section>

    {!values.profile?.onboardingCompleted && <section className="flex flex-col justify-between gap-3 rounded-2xl border border-blue-200 bg-blue-50/70 p-5 sm:flex-row sm:items-center">
      <div className="flex items-start gap-3"><UserRound size={20} className="mt-0.5 text-[#1746D1]"/><div><h2 className="font-bold text-[#0B1B3D]">Complete your profile</h2><p className="mt-1 text-sm text-[#475569]">Add your details to improve job relevance and apply for roles.</p></div></div>
      <Link href="/candidate/profile" className="text-sm font-bold text-[#1746D1] hover:underline">Complete profile <ArrowRight size={15} className="inline"/></Link>
    </section>}

    <section className="space-y-4">
      <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
        <div><h2 className="text-xl font-bold tracking-tight text-[#0B1B3D]">Recommended jobs</h2><p className="mt-1 text-sm text-[#64748B]">A simple list of current opportunities based on your profile.</p></div>
        <Link href="/candidate/jobs" className="text-sm font-bold text-[#1746D1] hover:underline">See all jobs <ArrowRight size={14} className="inline"/></Link>
      </div>
      {!values.hasResume && <div className="flex items-center gap-3 rounded-xl border border-blue-100 bg-blue-50/60 p-4 text-sm text-[#475569]"><FileText size={19} className="shrink-0 text-[#1746D1]"/><span>Upload your CV in Profile to prepare for CV-based job matching.</span><Link href="/candidate/profile" className="ml-auto shrink-0 font-bold text-[#1746D1]">Upload CV</Link></div>}
      {values.hasResume && <p className="rounded-xl border border-amber-100 bg-amber-50/70 p-3 text-xs text-amber-800">Your CV is uploaded. A verified match percentage will appear after CV text analysis is available; no estimated score is shown.</p>}
      {values.jobsRows.length ? <div className="divide-y divide-[#E2E8F0] rounded-2xl border border-[#E2E8F0] bg-white">
        {values.jobsRows.map((job)=><Link key={job.id} href={`/candidate/jobs/${job.slug}`} className="flex flex-col gap-2 p-4 transition hover:bg-blue-50/40 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div className="min-w-0"><h3 className="font-bold text-[#0B1B3D] hover:text-[#1746D1]">{job.title}</h3><p className="mt-1 text-sm text-[#64748B]">{job.companyName}</p><p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#94A3B8]"><span className="inline-flex items-center gap-1"><MapPin size={12}/>{job.location || (job.workplaceType === "remote" ? "Remote" : "Location not specified")}</span><span>{job.employmentType.replaceAll("_"," ")}</span>{job.experienceLevel && <span>{job.experienceLevel} level</span>}</p></div>
          <span className="shrink-0 text-sm font-semibold text-[#1746D1]">View job <ArrowRight size={14} className="inline"/></span>
        </Link>)}
      </div> : <p className="rounded-xl border border-dashed border-[#E2E8F0] bg-white p-6 text-sm text-[#64748B]">No published opportunities are available right now.</p>}
    </section>
  </div>;
}
