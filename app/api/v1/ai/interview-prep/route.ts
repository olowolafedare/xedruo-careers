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

const prepSchema = z.object({
  jobId: z.string().uuid(),
  focus: z.string().trim().max(1000).optional().nullable(),
});

export const POST = withCentralAuthErrors(async function POST(
  request: NextRequest,
) {
  try {
    const auth = await requireApiUser();
    const unauthorized = requireAiAuth(auth);
    if (!auth) return unauthorized ?? NextResponse.json({ error: "Authentication required." }, { status: 401 });

    const parsed = prepSchema.safeParse(
      await request.json().catch(() => null),
    );
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Choose a job to prepare for." },
        { status: 400 },
      );
    }

    const db = getDb();
    const [job] = await db
      .select()
      .from(jobs)
      .where(eq(jobs.id, parsed.data.jobId))
      .limit(1);
    if (!job) {
      return NextResponse.json({ error: "Job not found." }, { status: 404 });
    }

    const [profile] = await db
      .select()
      .from(candidateProfiles)
      .where(eq(candidateProfiles.accountId, auth.account.id))
      .limit(1);
    const resume = await loadResumeTextForPrompt({ accountId: auth.account.id });

    const { conversationId, answer } = await runAiTask({
      accountId: auth.account.id,
      kind: "interview_prep",
      userContent: `Prepare me for an interview for “${job.title}”.`,
      title: `Interview prep: ${job.title}`,
      jobId: job.id,
      query: [
        "Prepare this candidate for an interview for the job below on HIREUO.",
        "Give: (1) likely interview questions based on the job description, (2) talking points drawn only from the candidate profile/CV, (3) honest gaps to prepare for, and (4) thoughtful questions the candidate can ask the employer. Never invent the candidate's experience or the employer's process, salary, or timeline.",
        "",
        `Job title: ${job.title}`,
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
        parsed.data.focus?.trim()
          ? untrustedBlock("CANDIDATE FOCUS", parsed.data.focus.trim())
          : "",
      ]
        .filter(Boolean)
        .join("\n"),
    });

    return NextResponse.json({
      success: true,
      conversationId,
      jobId: job.id,
      preparation: answer,
      text: answer,
    });
  } catch (error) {
    if (error instanceof CentralAuthError) throw error;
    const aiError = aiErrorResponse(error);
    if (aiError) return aiError;
    console.error("HIREUO AI interview prep failed:", error);
    return NextResponse.json(
      { error: "Xedrion AI could not prepare interview notes right now." },
      { status: 502 },
    );
  }
});
