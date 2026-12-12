import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";

import { requireApiUser } from "@/src/lib/auth/require-api-user";
import { CentralAuthError } from "@/src/lib/auth/central-auth";
import { withCentralAuthErrors } from "@/src/lib/auth/central-auth-response";
import { getDb } from "@/src/lib/db";
import { candidateProfiles, jobs } from "@/src/lib/db/schema";
import {
  aiErrorResponse,
  loadResumeTextForPrompt,
  requireAiAuth,
  runAiTask,
  untrustedBlock,
} from "@/src/lib/ai/ai-store";

const draftSchema = z.object({
  jobId: z.string().uuid(),
  notes: z.string().trim().max(4000).optional().nullable(),
  answers: z.string().trim().max(6000).optional().nullable(),
});

export const POST = withCentralAuthErrors(async function POST(
  request: NextRequest,
) {
  try {
    const auth = await requireApiUser();
    const unauthorized = requireAiAuth(auth);
    if (!auth) return unauthorized ?? NextResponse.json({ error: "Authentication required." }, { status: 401 });

    const parsed = draftSchema.safeParse(
      await request.json().catch(() => null),
    );
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Choose a job to draft an application for." },
        { status: 400 },
      );
    }

    const db = getDb();
    const [job] = await db
      .select()
      .from(jobs)
      .where(eq(jobs.id, parsed.data.jobId))
      .limit(1);
    if (!job || job.status !== "published") {
      return NextResponse.json(
        { error: "That job is not open for applications." },
        { status: 404 },
      );
    }

    const [profile] = await db
      .select()
      .from(candidateProfiles)
      .where(eq(candidateProfiles.accountId, auth.account.id))
      .limit(1);
    const resume = await loadResumeTextForPrompt({ accountId: auth.account.id });

    const { conversationId, answer } = await runAiTask({
      accountId: auth.account.id,
      kind: "application_draft",
      userContent: `Draft an application for “${job.title}”.`,
      title: `Application draft: ${job.title}`,
      jobId: job.id,
      context: { documentId: resume?.documentId ?? null },
      query: [
        "Draft a cover letter / application message for this candidate for this job on HIREUO.",
        "Write in first person as the candidate. Use only facts from the candidate profile and CV below plus the candidate's own notes. Never invent employers, dates, qualifications, salary expectations, or availability. If evidence is thin, keep the letter general and honest.",
        "Return only the draft letter, ready for the candidate to edit. Nothing will be submitted automatically.",
        "",
        `Job title: ${job.title}`,
        job.location ? `Location: ${job.location}` : "",
        job.employmentType ? `Employment type: ${job.employmentType}` : "",
        "",
        untrustedBlock("JOB DESCRIPTION", `${job.description}\n${job.responsibilities ?? ""}\n${job.requirements ?? ""}`),
        "",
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
        parsed.data.notes?.trim()
          ? untrustedBlock("CANDIDATE NOTES", parsed.data.notes.trim())
          : "",
        parsed.data.answers?.trim()
          ? untrustedBlock("CANDIDATE ANSWERS", parsed.data.answers.trim())
          : "",
      ]
        .filter(Boolean)
        .join("\n"),
    });

    return NextResponse.json({
      success: true,
      conversationId,
      jobId: job.id,
      draft: answer,
      text: answer,
      note: "Draft only. Review and edit before submitting any application.",
    });
  } catch (error) {
    if (error instanceof CentralAuthError) throw error;
    const aiError = aiErrorResponse(error);
    if (aiError) return aiError;
    console.error("HIREUO AI application draft failed:", error);
    return NextResponse.json(
      { error: "Xedrion AI could not draft this application right now." },
      { status: 502 },
    );
  }
});
