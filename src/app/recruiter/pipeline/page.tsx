import { redirect } from "next/navigation";
import Link from "next/link";
import { Activity } from "lucide-react";
import { and, count, desc, eq } from "drizzle-orm";

import {
  getPageRange,
  getTotalPages,
  parsePage,
  DEFAULT_PAGE_SIZE,
} from "@/src/lib/pagination";
import { VerifiedBadge } from "@/src/components/shared/verified-badge";
import { getVerifiedAccountIds } from "@/src/lib/badges/store";
import { getDb } from "@/src/lib/db";
import {
  applications,
  candidateProfiles,
  jobs,
} from "@/src/lib/db/schema";
import { requireRecruiter } from "../_lib/context";
import { ApplicationStage } from "@/src/components/recruiter/application-stage";
import { Pagination } from "@/src/components/recruiter/pagination";
import { Avatar } from "@/src/components/shared/avatar";
import { createProfilePictureUrl } from "@/src/lib/storage/r2";
import { isOwnJob } from "@/src/app/recruiter/_lib/own-jobs";

const columns = [
  "submitted",
  "under_review",
  "shortlisted",
  "assessment",
  "interview",
  "offered",
  "hired",
  "rejected",
  "withdrawn",
] as const;

export default async function RecruiterPipelinePage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; stage?: string }>;
}) {
  const [{ page: pageParam, stage: stageParam }, { company, membership }] = await Promise.all([
    searchParams,
    requireRecruiter(),
  ]);

  const page = parsePage(pageParam);
  const shortlistedOnly = stageParam === "shortlisted";
  const { from, to } = getPageRange(page, DEFAULT_PAGE_SIZE);
  const db = getDb();
  const applicationConditions = [isOwnJob(company.id)];
  if (shortlistedOnly) {
    applicationConditions.push(eq(applications.status, "shortlisted"));
  }

  const [[countResult], applicationRows] = await Promise.all([
    db
      .select({ total: count() })
      .from(applications)
      .innerJoin(jobs, eq(applications.jobId, jobs.id))
      .where(and(...applicationConditions)),

    db
      .select({
        id: applications.id,
        candidateId: applications.candidateAccountId,
        status: applications.status,
        appliedAt: applications.submittedAt,
        candidateName: candidateProfiles.fullName,
        profilePictureKey: candidateProfiles.profilePictureKey,
        jobTitle: jobs.title,
        jobSlug: jobs.slug,
      })
      .from(applications)
      .innerJoin(jobs, eq(applications.jobId, jobs.id))
      .leftJoin(
        candidateProfiles,
        eq(
          applications.candidateAccountId,
          candidateProfiles.accountId,
        ),
      )
      .where(and(...applicationConditions))
      .orderBy(desc(applications.submittedAt))
      .limit(to - from + 1)
      .offset(from),
  ]);

  const total = countResult?.total ?? 0;
  const totalPages = getTotalPages(total, DEFAULT_PAGE_SIZE);

  if (total > 0 && page > totalPages) {
    redirect(`/recruiter/pipeline?page=${totalPages}`);
  }

  const backUrl = `/recruiter/pipeline?page=${page}${shortlistedOnly ? "&stage=shortlisted" : ""}`;

  const verified = await getVerifiedAccountIds(applicationRows.map((row) => row.candidateId));

  // Generate profile picture URLs for all applications
  const applicationsWithUrls = await Promise.all(
    applicationRows.map(async (application) => {
      let profilePictureUrl: string | null = null;
      if (application.profilePictureKey) {
        try {
          profilePictureUrl = await createProfilePictureUrl(application.profilePictureKey);
        } catch (error) {
          console.error("Failed to generate profile picture URL:", error);
        }
      }
      return { ...application, profilePictureUrl };
    })
  );

  const stageApplications = new Map<
    string,
    typeof applicationsWithUrls
  >();

  for (const stage of columns) {
    stageApplications.set(stage, []);
  }

  for (const application of applicationsWithUrls) {
    stageApplications.get(application.status)?.push(application);
  }

  const canEditApplications = ["owner", "admin", "hr_manager", "recruiter"].includes(membership.role);

  return (
    <div className="space-y-7">
      <header>
        <p className="text-xs font-bold uppercase tracking-wider text-[#1746D1]">HIRING FLOW</p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-[#0B1B3D]">
          {shortlistedOnly ? "Shortlisted Candidates" : "Candidate pipeline"}
        </h1>
        <p className="mt-1.5 text-sm leading-6 text-[#64748B]">
          {shortlistedOnly
            ? "Review candidates your team has shortlisted"
            : "Move each application forward as your team reviews candidates"}
        </p>
      </header>

      {applicationRows.length ? (
        <>
          <p className="text-xs text-[#94A3B8]">
            Showing {from + 1}–{Math.min(from + applicationRows.length, total)}{" "}
            of {total} applications. Stage totals reflect this page.
          </p>

          <section className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
            {(shortlistedOnly ? ["shortlisted"] as const : columns).map((stage) => {
              const stageApps = stageApplications.get(stage) ?? [];

              return (
                <div
                  key={stage}
                  className="min-h-52 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFF] p-3.5"
                >
                  <div className="flex items-center justify-between px-1 pb-3">
                    <h2 className="text-sm font-bold capitalize text-[#0B1B3D]">
                      {stage.replaceAll("_", " ")}
                    </h2>
                    <span className="rounded-full border border-[#E2E8F0] bg-white px-2 py-0.5 text-xs font-semibold text-[#0B1B3D]">
                      {stageApps.length}
                    </span>
                  </div>

                  <div className="space-y-2.5">
                    {stageApps.map((application) => {
                      const profilePictureUrl = application.profilePictureUrl;

                      return (
                        <article
                          key={application.id}
                          className="rounded-xl border border-[#E2E8F0] bg-white p-3.5 shadow-xs"
                        >
                          <Link
                            href={`/recruiter/candidates/${application.candidateId}?applicationId=${application.id}&returnTo=${encodeURIComponent(backUrl)}`}
                            className="flex items-center gap-2 text-sm font-bold text-[#0B1B3D] hover:text-[#1746D1] transition"
                          >
                            <Avatar src={profilePictureUrl} name={application.candidateName || undefined} size="xs" />
                            {application.candidateName || "Candidate"}
                            {verified.has(application.candidateId) && <VerifiedBadge />}
                          </Link>

                          <Link
                            href={`/recruiter/jobs/${application.jobSlug}`}
                            className="mt-1 block truncate text-xs text-[#64748B] hover:text-[#1746D1]"
                          >
                            {application.jobTitle || "Job opening"}
                          </Link>

                          <div className="mt-3">
                            <ApplicationStage
                              id={application.id}
                              status={application.status}
                              canEdit={canEditApplications}
                            />
                          </div>
                        </article>
                      );
                    })}

                    {stageApps.length === 0 && (
                      <p className="rounded-xl px-3 py-5 text-center text-xs text-[#94A3B8]">
                        No candidates on this page
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </section>

          <Pagination
            basePath="/recruiter/pipeline"
            page={page}
            totalPages={totalPages}
            extraParams={shortlistedOnly ? { stage: "shortlisted" } : undefined}
          />
        </>
      ) : (
        <section className="grid min-h-80 place-items-center rounded-2xl border border-dashed border-[#E2E8F0] bg-white px-6 py-12 text-center">
          <div>
            <span className="mx-auto grid size-12 place-items-center rounded-xl bg-blue-50 text-[#1746D1]">
              <Activity size={22} />
            </span>
            <h2 className="mt-5 text-lg font-bold text-[#0B1B3D]">
              Your pipeline is ready
            </h2>
            <p className="mt-2 max-w-md text-sm leading-6 text-[#64748B]">
              When candidates apply, their applications will appear here so you
              can move them through each stage
            </p>
          </div>
        </section>
      )}
    </div>
  );
}
