import { NextRequest, NextResponse } from "next/server";
import { and, asc, desc, eq, inArray, isNull, or } from "drizzle-orm";

import { getDb } from "@/src/lib/db";
import {
  applications,
  candidateAwards,
  candidateCertifications,
  candidateEducationRecords,
  candidateLanguages,
  candidateProfessionalActivities,
  candidateProfiles,
  candidateDocuments,
  candidateProjects,
  candidateSkillRecords,
  candidateWorkExperiences,
  companyMemberships,
  jobs,
  applicationAnswers,
  jobQuestions,
  applicationStatusHistory,
  accounts,
  recruiterProfiles,
} from "@/src/lib/db/schema";
import { getVerifiedAccountIds } from "@/src/lib/badges/store";
import { getApplicationSummary } from "@/src/lib/applications/summary";
import { requireApiUser } from "@/src/lib/auth/require-api-user";
import { CentralAuthError } from "@/src/lib/auth/central-auth";
import { withCentralAuthErrors } from "@/src/lib/auth/central-auth-response";
import {
  createProfilePictureUrl,
} from "@/src/lib/storage/r2";

async function resolveNames(db: ReturnType<typeof getDb>, accountIds: string[]): Promise<Map<string, string | null>> {
  if (accountIds.length === 0) return new Map();
  const [candidateNames, recruiterNames] = await Promise.all([
    db
      .select({ accountId: candidateProfiles.accountId, fullName: candidateProfiles.fullName })
      .from(candidateProfiles)
      .where(or(...accountIds.map((id) => eq(candidateProfiles.accountId, id)))),
    db
      .select({ accountId: recruiterProfiles.accountId, fullName: recruiterProfiles.fullName })
      .from(recruiterProfiles)
      .where(or(...accountIds.map((id) => eq(recruiterProfiles.accountId, id)))),
  ]);

  const nameMap = new Map<string, string | null>();
  for (const c of candidateNames) nameMap.set(c.accountId, c.fullName);
  for (const r of recruiterNames) nameMap.set(r.accountId, r.fullName);
  return nameMap;
}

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
    // The company the recruiter is looking on behalf of. They only see what was sent to it.
    let viewingCompanyId = "";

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
        .where(and(eq(applications.id, applicationId), eq(applications.candidateAccountId, candidateId), isNull(jobs.providerId)))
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
      viewingCompanyId = application.companyId;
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
            isNull(jobs.providerId),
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
      viewingCompanyId = membership.companyId;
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

    const isPrivateProfile = !profile.discoverable;

    const documents = await db
      .select()
      .from(candidateDocuments)
      // ID documents and files made for other employers stay private.
      .where(and(
        eq(candidateDocuments.accountId, candidateId),
        inArray(candidateDocuments.documentType, ["resume", "certificate"]),
      ))
      .orderBy(desc(candidateDocuments.createdAt));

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
          eq(jobs.companyId, viewingCompanyId),
          isNull(jobs.providerId),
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


      const statusHistoryRows = await db
        .select({
          id: applicationStatusHistory.id,
          oldStatus: applicationStatusHistory.oldStatus,
          newStatus: applicationStatusHistory.newStatus,
          changedBy: applicationStatusHistory.changedBy,
          note: applicationStatusHistory.note,
          createdAt: applicationStatusHistory.createdAt,
        })
        .from(applicationStatusHistory)
        .where(eq(applicationStatusHistory.applicationId, applicationId))
        .orderBy(desc(applicationStatusHistory.createdAt));

      const changedByIds = [...new Set(statusHistoryRows.map((r) => r.changedBy))];
      const nameMap = await resolveNames(db, changedByIds);

      const statusHistory = statusHistoryRows.map((r) => ({
        ...r,
        changedByName: nameMap.get(r.changedBy) ?? null,
      }));


      const summary = await getApplicationSummary(applicationId);
      // Applications from before the form on Hireuo have no files of their own, so the latest CVs are shown.
      const applicationDocuments = summary.submission
        ? summary.documents.map(({ name, type, ...document }) => ({ ...document, originalName: name, documentType: type }))
        : await db
            .select({ id: candidateDocuments.id, originalName: candidateDocuments.originalName, documentType: candidateDocuments.documentType, mimeType: candidateDocuments.mimeType, sizeBytes: candidateDocuments.sizeBytes, createdAt: candidateDocuments.createdAt })
            .from(candidateDocuments)
            .where(and(eq(candidateDocuments.accountId, candidateId), eq(candidateDocuments.documentType, "resume")))
            .orderBy(desc(candidateDocuments.createdAt))
            .limit(5);
      // Kept as sent, so changing a job's questions later does not lose an answer.
      const sentAnswers = summary.submission?.answers.filter(({ type }) => type !== "file").map(({ key, question, type, text }) => ({
        id: key, questionId: key, answer: text, question, questionType: type, options: null, isRequired: false,
      }));

      applicationSpecificData = {
        answers: sentAnswers ?? answers,
        contact: summary.submission && {
          reference: summary.submission.reference,
          fullName: summary.submission.fullName,
          email: summary.submission.email,
          phone: summary.submission.phone,
          location: summary.submission.location,
          linkedinUrl: summary.submission.linkedinUrl,
          portfolioUrl: summary.submission.portfolioUrl,
        },
        delivery: summary.delivery,
        statusHistory,
        applicationDocuments,
      };
    }


    const [account] = await db
      .select({ email: accounts.email, emailVerified: accounts.emailVerified })
      .from(accounts)
      .where(eq(accounts.id, candidateId))
      .limit(1);

    let profilePictureUrl: string | null = null;
    if (profile.profilePictureKey) {
      try {
        profilePictureUrl = await createProfilePictureUrl(profile.profilePictureKey);
      } catch (error) {
        console.error("Failed to generate profile picture URL:", error);
      }
    }

    // A private profile is still a valid page for the recruiter who owns the
    // application, but the candidate's profile details stay hidden.
    const verified = (await getVerifiedAccountIds([candidateId])).has(candidateId);
    const visibleProfile = isPrivateProfile
      ? {
          ...profile,
          verified,
          phone: null,
          contactEmail: null,
          country: null,
          state: null,
          city: null,
          linkedinUrl: null,
          githubUrl: null,
          portfolioUrl: null,
          websiteUrl: null,
          yearsExperience: null,
          workplacePreference: null,
          searchTiming: null,
        }
      : { ...profile, verified };

    const profileSections = isPrivateProfile
      ? null
      : {
          workExperience: await db
            .select()
            .from(candidateWorkExperiences)
            .where(eq(candidateWorkExperiences.profileId, profile.id))
            .orderBy(asc(candidateWorkExperiences.sortOrder)),
          education: await db
            .select()
            .from(candidateEducationRecords)
            .where(eq(candidateEducationRecords.profileId, profile.id))
            .orderBy(asc(candidateEducationRecords.sortOrder)),
          skills: await db
            .select()
            .from(candidateSkillRecords)
            .where(eq(candidateSkillRecords.profileId, profile.id))
            .orderBy(asc(candidateSkillRecords.sortOrder)),
          certifications: await db
            .select()
            .from(candidateCertifications)
            .where(eq(candidateCertifications.profileId, profile.id))
            .orderBy(asc(candidateCertifications.sortOrder)),
          projects: await db
            .select()
            .from(candidateProjects)
            .where(eq(candidateProjects.profileId, profile.id))
            .orderBy(asc(candidateProjects.sortOrder)),
          languages: await db
            .select()
            .from(candidateLanguages)
            .where(eq(candidateLanguages.profileId, profile.id))
            .orderBy(asc(candidateLanguages.sortOrder)),
          awards: await db
            .select()
            .from(candidateAwards)
            .where(eq(candidateAwards.profileId, profile.id))
            .orderBy(asc(candidateAwards.sortOrder)),
          activities: await db
            .select()
            .from(candidateProfessionalActivities)
            .where(eq(candidateProfessionalActivities.profileId, profile.id))
            .orderBy(asc(candidateProfessionalActivities.sortOrder)),
        };

    return NextResponse.json({
      success: true,
      isPrivate: isPrivateProfile,
      profile: visibleProfile,
      profileSections,
      profilePictureUrl,
      documents: isPrivateProfile ? [] : documents,
      applications: candidateApplications,
      applicationSpecificData,
      accountEmail: isPrivateProfile ? null : (account?.email ?? null),
      accountEmailVerified: isPrivateProfile
        ? false
        : (account?.emailVerified ?? false),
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