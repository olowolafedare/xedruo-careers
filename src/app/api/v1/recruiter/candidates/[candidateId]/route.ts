import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";

import { getDb } from "@/src/lib/db";
import {
  applications,
  candidateProfiles,
  candidateDocuments,
  companyMemberships,
  jobs,
  applicationAnswers,
  jobQuestions,
  applicationStatusHistory,
  accounts,
} from "@/src/lib/db/schema";
import { requireApiUser } from "@/src/lib/auth/require-api-user";
import { CentralAuthError } from "@/src/lib/auth/central-auth";
import { withCentralAuthErrors } from "@/src/lib/auth/central-auth-response";

export const GET = withCentralAuthErrors(async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ candidateId: string }> },
) {
  try {
    const auth = await requireApiUser();

    if (!auth) {
      return NextResponse.json(
        { error: "Authentication required" },
        { status: 401 },
      );
    }

    const { candidateId } = await params;
    const { searchParams } = new URL(request.url);
    const applicationId = searchParams.get("applicationId");

    const db = getDb();

 
    let candidateAccess = false;

    if (applicationId) {

      const [application] = await db
        .select({
          id: applications.id,
          candidateAccountId: applications.candidateAccountId,
          companyId: jobs.companyId,
          jobTitle: jobs.title,
          jobSlug: jobs.slug,
          status: applications.status,
          appliedAt: applications.submittedAt,
          coverLetter: applications.coverLetter,
        })
        .from(applications)
        .innerJoin(jobs, eq(applications.jobId, jobs.id))
        .where(and(eq(applications.id, applicationId), eq(applications.candidateAccountId, candidateId)))
        .limit(1);

      if (!application) {
        return NextResponse.json(
          { error: "Application not found" },
          { status: 404 },
        );
      }

      const [membership] = await db
        .select({ role: companyMemberships.role })
        .from(companyMemberships)
        .where(
          and(
            eq(companyMemberships.companyId, application.companyId),
            eq(companyMemberships.accountId, auth.account.id),
            eq(companyMemberships.status, "active"),
          ),
        )
        .limit(1);

      if (
        !membership ||
        !["owner", "admin", "hr_manager", "recruiter"].includes(membership.role)
      ) {
        return NextResponse.json(
          { error: "You are not authorized to view this candidate" },
          { status: 403 },
        );
      }

      candidateAccess = true;
    } else {

      const [membership] = await db
        .select({ companyId: companyMemberships.companyId, role: companyMemberships.role })
        .from(companyMemberships)
        .where(
          and(
            eq(companyMemberships.accountId, auth.account.id),
            eq(companyMemberships.status, "active"),
          ),
        )
        .limit(1);

      if (!membership || !["owner", "admin", "hr_manager", "recruiter"].includes(membership.role)) {
        return NextResponse.json(
          { error: "You are not authorized to view candidates" },
          { status: 403 },
        );
      }

      const [candidateApplication] = await db
        .select({ id: applications.id })
        .from(applications)
        .innerJoin(jobs, eq(applications.jobId, jobs.id))
        .where(
          and(
            eq(applications.candidateAccountId, candidateId),
            eq(jobs.companyId, membership.companyId),
          ),
        )
        .limit(1);

      if (!candidateApplication) {
        return NextResponse.json(
          { error: "Candidate has not applied to your company's jobs" },
          { status: 403 },
        );
      }

      candidateAccess = true;
    }

    if (!candidateAccess) {
      return NextResponse.json(
        { error: "You are not authorized to view this candidate" },
        { status: 403 },
      );
    }


    const [profile] = await db
      .select()
      .from(candidateProfiles)
      .where(eq(candidateProfiles.accountId, candidateId))
      .limit(1);

    if (!profile) {
      return NextResponse.json(
        { error: "Candidate profile not found" },
        { status: 404 },
      );
    }

    const documents = await db
      .select()
      .from(candidateDocuments)
      .where(eq(candidateDocuments.accountId, candidateId))
      .orderBy(desc(candidateDocuments.createdAt));

    let membership: { companyId: string } | null = null;
    if (!applicationId) {
      const [m] = await db
        .select({ companyId: companyMemberships.companyId })
        .from(companyMemberships)
        .where(
          and(
            eq(companyMemberships.accountId, auth.account.id),
            eq(companyMemberships.status, "active"),
          ),
        )
        .limit(1);
      membership = m;
    }

    const candidateApplications = await db
      .select({
        id: applications.id,
        jobId: applications.jobId,
        status: applications.status,
        appliedAt: applications.submittedAt,
        coverLetter: applications.coverLetter,
        withdrawnAt: applications.withdrawnAt,
        jobTitle: jobs.title,
        jobSlug: jobs.slug,
        jobLocation: jobs.location,
        jobEmploymentType: jobs.employmentType,
        jobWorkplaceType: jobs.workplaceType,
        companyId: jobs.companyId,
      })
      .from(applications)
      .innerJoin(jobs, eq(applications.jobId, jobs.id))
      .where(
        and(
          eq(applications.candidateAccountId, candidateId),
          membership ? eq(jobs.companyId, membership.companyId) : undefined,
        ),
      )
      .orderBy(desc(applications.submittedAt));

    let applicationSpecificData = null;
    if (applicationId) {

      const answers = await db
        .select({
          id: applicationAnswers.id,
          questionId: applicationAnswers.questionId,
          answer: applicationAnswers.answer,
          question: jobQuestions.question,
          questionType: jobQuestions.questionType,
          options: jobQuestions.options,
          isRequired: jobQuestions.isRequired,
        })
        .from(applicationAnswers)
        .innerJoin(jobQuestions, eq(applicationAnswers.questionId, jobQuestions.id))
        .where(
          and(
            eq(applicationAnswers.applicationId, applicationId),
            eq(applicationAnswers.jobId, (await db.select({ jobId: applications.jobId }).from(applications).where(eq(applications.id, applicationId)).limit(1))[0]?.jobId || ""),
          ),
        );


      const statusHistory = await db
        .select({
          id: applicationStatusHistory.id,
          oldStatus: applicationStatusHistory.oldStatus,
          newStatus: applicationStatusHistory.newStatus,
          changedBy: applicationStatusHistory.changedBy,
          note: applicationStatusHistory.note,
          createdAt: applicationStatusHistory.createdAt,
          changedByName: accounts.fullName,
        })
        .from(applicationStatusHistory)
        .leftJoin(accounts, eq(applicationStatusHistory.changedBy, accounts.id))
        .where(eq(applicationStatusHistory.applicationId, applicationId))
        .orderBy(desc(applicationStatusHistory.createdAt));


      const applicationDocuments = await db
        .select()
        .from(candidateDocuments)
        .where(
          and(
            eq(candidateDocuments.accountId, candidateId),
            eq(candidateDocuments.documentType, "resume"),
          ),
        )
        .orderBy(desc(candidateDocuments.createdAt))
        .limit(5);

      applicationSpecificData = {
        answers,
        statusHistory,
        applicationDocuments,
      };
    }


    const [account] = await db
      .select({ email: accounts.email, emailVerified: accounts.emailVerified })
      .from(accounts)
      .where(eq(accounts.id, candidateId))
      .limit(1);

    return NextResponse.json({
      success: true,
      profile,
      documents,
      applications: candidateApplications,
      applicationSpecificData,
      accountEmail: account?.email ?? null,
      accountEmailVerified: account?.emailVerified ?? false,
    });
  } catch (error) {
    if (error instanceof CentralAuthError) throw error;
    console.error("Candidate profile retrieval failed:", error);

    return NextResponse.json(
      { error: "Unable to retrieve candidate profile." },
      { status: 500 },
    );
  }
});