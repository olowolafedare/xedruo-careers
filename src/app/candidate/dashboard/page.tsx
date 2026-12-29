import { Suspense } from "react";
import Link from "next/link";
import { Bookmark, ChevronRight, MessageSquare, Search } from "lucide-react";
import { and, asc, count, desc, eq, gt, isNull, sql } from "drizzle-orm";
import { requireUser } from "@/src/lib/auth/require-user";
import { VerifiedBadge } from "@/src/components/shared/verified-badge";
import { getVerifiedAccountIds } from "@/src/lib/badges/store";
import { getDb } from "@/src/lib/db";
import {
  applications,
  candidateDocuments,
  candidateEducationRecords,
  candidateProfiles,
  candidateSkillRecords,
  candidateWorkExperiences,
  companies,
  interviews,
  jobs,
  messages,
  notifications,
  savedJobs,
} from "@/src/lib/db/schema";
import { getProfileCompletion } from "@/src/lib/candidate/profile-completion";
import { Avatar } from "@/src/components/shared/avatar";
import { createProfilePictureUrl } from "@/src/lib/storage/r2";
import { NextInterview } from "./next-interview";
import { RecommendedJobs, RecommendedJobsLoading } from "./recommended-jobs";

export const instant = false;

/** The road from applying to an offer. Every open application is at one of these stops. */
const STAGES = [
  { label: "Applied", statuses: ["submitted"] },
  { label: "In review", statuses: ["under_review", "shortlisted", "assessment"] },
  { label: "Interview", statuses: ["interview"] },
  { label: "Offer", statuses: ["offered", "hired"] },
];

const panelClass = "rounded-2xl border border-[#E2E8F0] bg-white shadow-xs";

function getTimeAgo(date: Date, now: number) {
  const minutes = Math.max(0, Math.round((now - date.getTime()) / 60_000));
  const format = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
  if (minutes < 60) return format.format(-minutes, "minute");
  if (minutes < 24 * 60) return format.format(-Math.round(minutes / 60), "hour");
  return format.format(-Math.round(minutes / (24 * 60)), "day");
}

export default async function CandidateDashboardPage() {
  const { account } = await requireUser("/candidate/dashboard");
  const db = getDb();

  const [[profile], resumeRows, stageRows, [nextInterview], [saved], [unread], updates, [work], [education], [skills]] = await Promise.all([
    db.select({
      onboardingCompleted: candidateProfiles.onboardingCompleted,
      city: candidateProfiles.city,
      state: candidateProfiles.state,
      country: candidateProfiles.country,
      workplacePreference: candidateProfiles.workplacePreference,
      fullName: candidateProfiles.fullName,
      headline: candidateProfiles.headline,
      summary: candidateProfiles.summary,
      phone: candidateProfiles.phone,
      yearsExperience: candidateProfiles.yearsExperience,
      searchTiming: candidateProfiles.searchTiming,
      profilePictureKey: candidateProfiles.profilePictureKey,
    }).from(candidateProfiles).where(eq(candidateProfiles.accountId, account.id)).limit(1),
    db.select({ id: candidateDocuments.id }).from(candidateDocuments).where(and(eq(candidateDocuments.accountId, account.id), eq(candidateDocuments.documentType, "resume"))).limit(1),
    db.select({ status: applications.status, total: count() }).from(applications).where(eq(applications.candidateAccountId, account.id)).groupBy(applications.status),
    db.select({
      startsAt: interviews.startsAt,
      format: interviews.format,
      jobTitle: jobs.title,
      companyName: sql<string | null>`COALESCE(${jobs.companyName}, ${companies.name})`,
    }).from(interviews)
      .innerJoin(applications, eq(interviews.applicationId, applications.id))
      .innerJoin(jobs, eq(applications.jobId, jobs.id))
      .leftJoin(companies, eq(jobs.companyId, companies.id))
      .where(and(eq(applications.candidateAccountId, account.id), eq(interviews.status, "scheduled"), gt(interviews.startsAt, new Date())))
      .orderBy(asc(interviews.startsAt)).limit(1),
    db.select({ total: count() }).from(savedJobs).where(eq(savedJobs.accountId, account.id)),
    db.select({ total: count() }).from(messages).where(and(eq(messages.recipientAccountId, account.id), isNull(messages.readAt))),
    db.select({ id: notifications.id, title: notifications.title, readAt: notifications.readAt, createdAt: notifications.createdAt })
      .from(notifications).where(eq(notifications.accountId, account.id)).orderBy(desc(notifications.createdAt)).limit(4),
    ...[candidateWorkExperiences, candidateEducationRecords, candidateSkillRecords].map((table) =>
      db.select({ total: count() }).from(table)
        .innerJoin(candidateProfiles, eq(table.profileId, candidateProfiles.id))
        .where(eq(candidateProfiles.accountId, account.id))),
  ]);
  const completion = getProfileCompletion({
    profile: profile ?? null,
    hasResume: resumeRows.length > 0,
    hasPicture: Boolean(profile?.profilePictureKey),
    workExperienceCount: work?.total ?? 0,
    educationCount: education?.total ?? 0,
    skillsCount: skills?.total ?? 0,
  });
  // A storage problem should cost the photo, not the whole page.
  const pictureUrl = profile?.profilePictureKey
    ? await createProfilePictureUrl(profile.profilePictureKey).catch(() => null)
    : null;
  const isVerified = (await getVerifiedAccountIds([account.id])).size > 0;
  const now = new Date().getTime();
  const firstName = profile?.fullName?.trim().split(/\s+/)[0];
  const stages = STAGES.map(({ label, statuses }) => ({
    label,
    total: stageRows.reduce((sum, row) => sum + (statuses.includes(row.status) ? row.total : 0), 0),
  }));
  const openApplications = stages.reduce((sum, { total }) => sum + total, 0);
  const savedTotal = saved?.total ?? 0;
  const unreadTotal = unread?.total ?? 0;
  const steps = completion.missing.slice(0, 3);

  return (
    <div className="space-y-5 sm:space-y-6">
      <section aria-label="Your applications" className="rounded-3xl bg-[#0B1B3D] p-5 text-white sm:p-8">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-4">
            <Avatar src={pictureUrl} name={profile?.fullName || undefined} size="xl" className="shrink-0" />
            <div className="min-w-0">
              <h1 className="break-words text-2xl font-extrabold tracking-tight sm:text-[28px]">{firstName ? `Welcome back, ${firstName}` : "Welcome"}{isVerified && <VerifiedBadge size="lg" className="ml-2" />}</h1>
              <p className="mt-1 line-clamp-2 break-words text-sm leading-6 text-[#B9C8EA]">{profile?.headline || "Add your job title in Profile"}</p>
            </div>
          </div>
          <Link href="/candidate/jobs" className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#2F66F6] px-5 text-sm font-bold text-white transition hover:bg-[#1746D1]">
            <Search size={17} aria-hidden="true" /> Find jobs
          </Link>
        </div>

        <Link href="/candidate/applications" aria-label="See my applications" className="group mt-8 block rounded-xl">
          <ol className="grid grid-cols-4">
            {stages.map(({ label, total }, index) => (
              <li key={label} className="relative flex flex-col items-center text-center">
                <span className={`text-3xl font-extrabold tabular-nums sm:text-4xl ${total ? "text-white" : "text-[#5D719E]"}`}>{total}</span>
                {index > 0 && <span className="absolute right-1/2 top-[52px] h-0.5 w-full bg-[#2B4178] sm:top-14" aria-hidden="true" />}
                <span className={`relative z-[1] mt-2.5 size-3.5 rounded-full ring-4 ring-[#0B1B3D] ${total ? "bg-[#5C8BFF]" : "bg-[#2B4178]"}`} aria-hidden="true" />
                <span className="mt-2.5 text-xs font-semibold min-[360px]:text-[13px] text-[#B9C8EA] group-hover:text-white sm:text-sm">{label}</span>
              </li>
            ))}
          </ol>
        </Link>
        {openApplications === 0 && <p className="mt-5 text-center text-sm text-[#B9C8EA]">Apply to a job and follow it here, from application to offer</p>}

        <div className="mt-7 grid gap-2.5 border-t border-[#22376B] pt-5 min-[360px]:grid-cols-2 sm:flex">
          {[
            { href: "/candidate/saved-jobs", icon: Bookmark, text: `${savedTotal} saved ${savedTotal === 1 ? "job" : "jobs"}` },
            { href: "/candidate/messages", icon: MessageSquare, text: unreadTotal ? `${unreadTotal} new ${unreadTotal === 1 ? "message" : "messages"}` : "Messages" },
          ].map(({ href, icon: Icon, text }) => (
            <Link key={href} href={href} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#162B5A] px-2 text-[13px] font-semibold text-white transition hover:bg-[#22376B] sm:px-4 sm:text-sm">
              <Icon size={16} className="text-[#8FB0FF]" aria-hidden="true" />{text}
            </Link>
          ))}
        </div>
      </section>

      <div className="grid items-start gap-5 sm:gap-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:grid-rows-[auto_auto_1fr]">
        {nextInterview && (
          <div className="lg:col-start-2">
            <NextInterview {...nextInterview} startsAt={nextInterview.startsAt.toISOString()} />
          </div>
        )}

        <section className={`${panelClass} overflow-hidden lg:col-start-1 lg:row-span-3 lg:row-start-1`}>
          <div className="flex items-center justify-between gap-4 border-b border-[#E2E8F0] px-5 py-4 sm:px-6">
            <h2 className="text-lg font-bold tracking-tight text-[#0B1B3D]">Best matches for you</h2>
            <Link href="/candidate/jobs" className="shrink-0 py-1 text-sm font-bold text-[#1746D1] hover:underline">See all jobs</Link>
          </div>
          <Suspense fallback={<RecommendedJobsLoading />}>
            <RecommendedJobs
              accountId={account.id}
              hasResume={resumeRows.length > 0}
              preferences={{ state: profile?.state, country: profile?.country, workplacePreference: profile?.workplacePreference }}
            />
          </Suspense>
        </section>

        {completion.percent < 100 && (
          <section className={`${panelClass} p-5 lg:col-start-2`}>
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="font-bold text-[#0B1B3D]">Your profile</h2>
              <p className="text-sm font-bold text-[#1746D1]">{completion.percent}% complete</p>
            </div>
            <div role="progressbar" aria-label="Profile completed" aria-valuenow={completion.percent} aria-valuemin={0} aria-valuemax={100} className="mt-3 h-2 overflow-hidden rounded-full bg-blue-50">
              <div className="h-full rounded-full bg-[#1746D1]" style={{ width: `${completion.percent}%` }} />
            </div>
            <ul className="mt-3 divide-y divide-[#E2E8F0]">
              {steps.map(({ key, label, points, tab }) => (
                <li key={key}>
                  <Link href={`/candidate/profile?tab=${tab}`} className="flex min-h-12 items-center gap-2 text-sm font-semibold text-[#0B1B3D] transition hover:text-[#1746D1]">
                    <span className="min-w-0 flex-1">{label}</span>
                    <span className="text-xs font-bold text-emerald-700">+{points}%</span>
                    <ChevronRight size={16} className="shrink-0 text-[#94A3B8]" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        {updates.length > 0 && (
          <section className={`${panelClass} p-5 lg:col-start-2`}>
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="font-bold text-[#0B1B3D]">Latest updates</h2>
              <Link href="/candidate/notifications" className="text-sm font-bold text-[#1746D1] hover:underline">See all</Link>
            </div>
            <ul className="mt-4 space-y-4">
              {updates.map(({ id, title, readAt, createdAt }) => (
                <li key={id} className="flex gap-3">
                  <span className={`mt-1.5 size-2 shrink-0 rounded-full ${readAt ? "bg-[#CBD5E1]" : "bg-[#1746D1]"}`} aria-hidden="true" />
                  <div className="min-w-0">
                    <p className={`break-words text-sm leading-snug text-[#0B1B3D] ${readAt ? "" : "font-bold"}`}>{!readAt && <span className="sr-only">New: </span>}{title}</p>
                    <p className="mt-1 text-[13px] text-[#64748B]">{getTimeAgo(createdAt, now)}</p>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
