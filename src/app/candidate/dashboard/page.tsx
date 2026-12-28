import { Suspense } from "react";
import Link from "next/link";
import { ArrowRight, MapPin } from "lucide-react";
import { and, eq } from "drizzle-orm";
import { requireUser } from "@/src/lib/auth/require-user";
import { getDb } from "@/src/lib/db";
import { candidateDocuments, candidateProfiles } from "@/src/lib/db/schema";
import { Avatar } from "@/src/components/shared/avatar";
import { getPostJobHref } from "@/src/lib/post-job";
import { createProfilePictureUrl } from "@/src/lib/storage/r2";
import { RecommendedJobs, RecommendedJobsLoading } from "./recommended-jobs";

export const instant = false;

export default async function CandidateDashboardPage() {
  const { account } = await requireUser("/candidate/dashboard");
  const db = getDb();

  const [[profile], resumeRows, postJobHref] = await Promise.all([
    db.select({
      onboardingCompleted: candidateProfiles.onboardingCompleted,
      city: candidateProfiles.city,
      state: candidateProfiles.state,
      country: candidateProfiles.country,
      workplacePreference: candidateProfiles.workplacePreference,
      fullName: candidateProfiles.fullName,
      headline: candidateProfiles.headline,
      profilePictureKey: candidateProfiles.profilePictureKey,
    }).from(candidateProfiles).where(eq(candidateProfiles.accountId, account.id)).limit(1),
    db.select({ id: candidateDocuments.id }).from(candidateDocuments).where(and(eq(candidateDocuments.accountId, account.id), eq(candidateDocuments.documentType, "resume"))).limit(1),
    getPostJobHref(account.id),
  ]);
  // A storage problem should cost the photo, not the whole page.
  const pictureUrl = profile?.profilePictureKey
    ? await createProfilePictureUrl(profile.profilePictureKey).catch(() => null)
    : null;
  const place = [profile?.city, profile?.state, profile?.country].filter(Boolean).join(", ");

  return <div className="space-y-8">
    <header className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs sm:p-6">
      <div className="flex items-center gap-4">
        <Avatar src={pictureUrl} name={profile?.fullName || undefined} size="xl" className="shrink-0" />
        <div className="min-w-0 flex-1">
          <h1 className="break-words text-xl font-extrabold tracking-tight text-[#0B1B3D] sm:text-2xl">{profile?.fullName || "Welcome"}</h1>
          <p className="mt-1 line-clamp-2 break-words text-sm leading-6 text-[#475569]">{profile?.headline || "Add your job title in Profile"}</p>
          {place && <p className="mt-1 flex items-center gap-1.5 text-[13px] text-[#64748B]"><MapPin size={14} className="shrink-0" aria-hidden="true" />{place}</p>}
        </div>
      </div>
      <div className="mt-5 grid grid-cols-2 gap-3 sm:flex">
        <Link href={profile?.onboardingCompleted ? "/candidate/profile" : "/applicant"} className="inline-flex items-center justify-center rounded-xl bg-blue-50 px-4 py-3 text-center text-sm font-bold text-[#1746D1] transition hover:bg-blue-100">
          {profile?.onboardingCompleted ? "View profile" : "Complete profile"}
        </Link>
        <Link href={postJobHref} className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#1746D1] px-4 py-3 text-sm font-bold text-white shadow-xs transition hover:bg-[#1237a8]">
          Post job <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div>
    </header>

    <section className="space-y-4">
      <div className="flex items-end justify-between gap-4">
        <div><h2 className="text-xl font-bold tracking-tight text-[#0B1B3D]">Recommended jobs</h2><p className="mt-1 text-sm text-[#64748B]">Matched to your CV and profile</p></div>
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
  </div>;
}
