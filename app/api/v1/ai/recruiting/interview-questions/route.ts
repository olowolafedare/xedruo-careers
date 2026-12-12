import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";

import { requireApiUser } from "@/src/lib/auth/require-api-user";
import { CentralAuthError } from "@/src/lib/auth/central-auth";
import { withCentralAuthErrors } from "@/src/lib/auth/central-auth-response";
import { getDb } from "@/src/lib/db";
import { jobs } from "@/src/lib/db/schema";
import {
  aiErrorResponse,
  getRecruiterMembership,
  requireAiAuth,
  runAiTask,
  untrustedBlock,
} from "@/src/lib/ai/ai-store";

const questionsSchema = z.object({
  jobId: z.string().uuid(),
  focus: z.string().trim().max(1000).optional().nullable(),
  count: z.number().int().min(1).max(20).optional().nullable(),
});

export const POST = withCentralAuthErrors(async function POST(
  request: NextRequest,
) {
  try {
    const auth = await requireApiUser();
    const unauthorized = requireAiAuth(auth);
    if (!auth) return unauthorized ?? NextResponse.json({ error: "Authentication required." }, { status: 401 });

    const parsed = questionsSchema.safeParse(
      await request.json().catch(() => null),
    );
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Choose a job to generate interview questions for." },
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

    const membership = await getRecruiterMembership(auth.account.id, job.companyId);
    if (!membership) {
      return NextResponse.json(
        { error: "You do not have recruiter access for this company." },
        { status: 403 },
      );
    }

    const count = parsed.data.count ?? 8;
    const { conversationId, answer } = await runAiTask({
      accountId: auth.account.id,
      kind: "interview_questions",
      userContent: `Interview questions for “${job.title}”.`,
      title: `Interview questions: ${job.title}`,
      jobId: job.id,
      query: [
        `Generate ${count} structured interview questions for this role on HIREUO, grouped by skill/competency from the job description, each with what a strong answer should evidence. Keep questions fair, lawful, and free of discriminatory assumptions. Return guidance only; nothing is sent to candidates automatically.`,
        "",
        `Job title: ${job.title}`,
        "",
        untrustedBlock("JOB DESCRIPTION", `${job.description}\n${job.responsibilities ?? ""}\n${job.requirements ?? ""}`),
        parsed.data.focus?.trim()
          ? untrustedBlock("RECRUITER FOCUS", parsed.data.focus.trim())
          : "",
      ]
        .filter(Boolean)
        .join("\n"),
    });

    return NextResponse.json({
      success: true,
      conversationId,
      jobId: job.id,
      questions: answer,
      text: answer,
      note: "Draft guidance only. Review questions before using them in an interview.",
    });
  } catch (error) {
    if (error instanceof CentralAuthError) throw error;
    const aiError = aiErrorResponse(error);
    if (aiError) return aiError;
    console.error("HIREUO AI interview questions failed:", error);
    return NextResponse.json(
      { error: "Xedrion AI could not generate interview questions right now." },
      { status: 502 },
    );
  }
});
