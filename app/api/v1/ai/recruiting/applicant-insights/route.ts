import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";

import { requireApiUser } from "@/src/lib/auth/require-api-user";
import { CentralAuthError } from "@/src/lib/auth/central-auth";
import { withCentralAuthErrors } from "@/src/lib/auth/central-auth-response";
import { getDb } from "@/src/lib/db";
import {
  applications,
  candidateProfiles,
  jobs,
} from "@/src/lib/db/schema";
import {
  aiErrorResponse,
  getRecruiterMembership,
  loadResumeTextForPrompt,
  requireAiAuth,
  runAiTask,
  untrustedBlock,
} from "@/src/lib/ai/ai-store";

const insightsSchema = z.object({
  applicationId: z.string().uuid(),
});

export const POST = withCentralAuthErrors(async function POST(
  request: NextRequest,
) {
  try {
    const auth = await requireApiUser();
    const unauthorized = requireAiAuth(auth);
    if (!auth) return unauthorized ?? NextResponse.json({ error: "Authentication required." }, { status: 401 });

    const parsed = insightsSchema.safeParse(
      await request.json().catch(() => null),
    );
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Choose an application to review." },
        { status: 400 },
      );
    }

    const db = getDb();
    const [application] = await db
      .select()
      .from(applications)
      .where(eq(applications.id, parsed.data.applicationId))
      .limit(1);
    if (!application) {
      return NextResponse.json(
        { error: "Application not found." },
        { status: 404 },
      );
    }

    const [job] = await db
      .select()
      .from(jobs)
      .where(eq(jobs.id, application.jobId))
      .limit(1);
    if (!job || job.providerId) {
      return NextResponse.json({ error: "Job not found." }, { status: 404 });
    }

    const membership = await getRecruiterMembership(auth.account.id, job.companyId);
    if (!membership) {
      return NextResponse.json(
        { error: "You do not have recruiter access for this company." },
        { status: 403 },
      );
    }

    const [profile] = await db
      .select()
      .from(candidateProfiles)
      .where(eq(candidateProfiles.accountId, application.candidateAccountId))
      .limit(1);
    const resume = await loadResumeTextForPrompt({
      accountId: application.candidateAccountId,
    });

    const { conversationId, answer } = await runAiTask({
      accountId: auth.account.id,
      kind: "applicant_insights",
      userContent: `Summarize this applicant for “${job.title}”.`,
      title: `Applicant insights: ${job.title}`,
      jobId: job.id,
      applicationId: application.id,
      context: { candidateAccountId: application.candidateAccountId },
      query: [
        "Summarize this applicant for a HIREUO recruiter reviewing an application.",
        "Provide: (1) a short evidence-based summary, (2) strengths directly supported by the profile/CV/cover letter, (3) gaps or risks stated cautiously as things to verify, and (4) suggested interview questions. You are advisory only: never recommend auto-shortlisting, auto-rejecting, hiring, or salary decisions, and never invent facts that are not in the sources.",
        "",
        `Job title: ${job.title}`,
        `Application status: ${application.status}`,
        "",
        untrustedBlock("JOB DESCRIPTION", `${job.description}\n${job.responsibilities ?? ""}\n${job.requirements ?? ""}`),
        untrustedBlock(
          "CANDIDATE PROFILE",
          JSON.stringify({
            fullName: profile?.fullName ?? null,
            country: profile?.country ?? null,
            state: profile?.state ?? null,
            yearsExperience: profile?.yearsExperience ?? null,
          }),
        ),
        resume?.hasText ? untrustedBlock("CV TEXT", resume.text) : "",
        application.coverLetter?.trim()
          ? untrustedBlock("COVER LETTER", application.coverLetter)
          : "",
      ]
        .filter(Boolean)
        .join("\n"),
    });

    return NextResponse.json({
      success: true,
      conversationId,
      applicationId: application.id,
      insights: answer,
      text: answer,
      note: "Advisory summary only. Make hiring decisions yourself from verified evidence and interviews.",
    });
  } catch (error) {
    if (error instanceof CentralAuthError) throw error;
    const aiError = aiErrorResponse(error);
    if (aiError) return aiError;
    console.error("HIREUO AI applicant insights failed:", error);
    return NextResponse.json(
      { error: "Xedrion AI could not summarize this applicant right now." },
      { status: 502 },
    );
  }
});
