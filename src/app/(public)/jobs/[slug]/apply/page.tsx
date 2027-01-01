import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { ArrowLeft } from "lucide-react";

import { ApplyForm } from "@/src/features/applications/apply-form";
import BrandLogo from "@/src/components/shared/brand-logo";
import ThemeToggle from "@/src/components/shared/theme-toggle";
import { getApplyJob, getReusableDocuments, loadApplicationForm } from "@/src/lib/applications/load";
import { getJobState } from "@/src/lib/applications/job-state";
import { requireUser } from "@/src/lib/auth/require-user";
import { getDb } from "@/src/lib/db";
import { applications, candidateProfiles } from "@/src/lib/db/schema";
import { formatJobLocation } from "@/src/lib/hireuo-jobs";

export const instant = false;
export const metadata: Metadata = { title: "Apply", robots: { index: false, follow: false } };

export default async function ApplyPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const path = `/jobs/${slug}/apply`;
  const { account, user } = await requireUser(path);
  const job = await getApplyJob(slug);
  const state = job ? getJobState(job) : "hidden";
  if (!job || state === "hidden") notFound();
  const jobPath = `/jobs/${job.slug}`;

  const db = getDb();
  const [[profile], [existing]] = await Promise.all([
    db.select().from(candidateProfiles).where(eq(candidateProfiles.accountId, account.id)).limit(1),
    db.select({ id: applications.id }).from(applications).where(and(eq(applications.jobId, job.id), eq(applications.candidateAccountId, account.id))).limit(1),
  ]);
  if (existing) redirect(`/candidate/applications/${existing.id}`);
  // The job page says why it is closed or paused.
  if (state !== "open") redirect(jobPath);
  if (!profile?.onboardingCompleted) redirect(`/applicant?next=${encodeURIComponent(path)}`);

  const [loaded, documents] = await Promise.all([loadApplicationForm(job), getReusableDocuments(account.id)]);
  if (loaded.state === "external") redirect(jobPath);

  return (
    <main className="min-h-screen bg-[#F8FAFF] text-[#0B1B3D]">
      <header className="border-b border-[#E2E8F0] bg-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-5 py-3.5 sm:px-8"><BrandLogo compact /><ThemeToggle /></div>
      </header>
      <div className="mx-auto max-w-3xl px-5 py-8 sm:px-8">
        <Link href={jobPath} className="inline-flex items-center gap-2 text-sm font-semibold text-[#64748B] transition hover:text-[#1746D1]"><ArrowLeft size={16} aria-hidden="true" />Back to the job</Link>
        <h1 className="mt-4 text-balance break-words text-[26px] font-extrabold leading-tight tracking-tight sm:text-[32px]">Apply for {job.title}</h1>
        <p className="mt-1.5 break-words text-[15px] text-[#64748B]">{job.employer}, {formatJobLocation({ location: job.location, workplace_type: job.workplaceType })}</p>
        {loaded.state === "ready" ? (
          <ApplyForm
            job={{ id: job.id, path: jobPath, employer: job.employer }}
            form={loaded.form}
            documents={documents}
            inWorkspace={loaded.route.inWorkspace}
            start={{
              fullName: profile.fullName ?? "",
              email: profile.contactEmail ?? user.email ?? account.email ?? "",
              phone: profile.phone ?? "",
              location: [profile.city, profile.state, profile.country].filter(Boolean).join(", "),
              linkedinUrl: profile.linkedinUrl ?? "",
              portfolioUrl: profile.portfolioUrl ?? profile.websiteUrl ?? "",
            }}
          />
        ) : (
          <section className="mt-6 rounded-2xl border border-[#E2E8F0] bg-white p-5 sm:p-8">
            <h2 className="text-lg font-bold">{loaded.state === "closed" ? "This job has closed" : "The form can't be opened right now"}</h2>
            <p className="mt-1.5 text-[15px] leading-6 text-[#475569]">{loaded.state === "closed" ? "The employer stopped taking applications for it." : "Nothing is wrong with your account. Try again in a few minutes."}</p>
            <Link href={loaded.state === "closed" ? "/candidate/jobs" : path} className="mt-5 inline-flex min-h-11 items-center rounded-xl bg-[#1746D1] px-5 text-sm font-bold text-white transition hover:bg-[#1237a8]">{loaded.state === "closed" ? "Find other jobs" : "Try again"}</Link>
          </section>
        )}
      </div>
    </main>
  );
}
