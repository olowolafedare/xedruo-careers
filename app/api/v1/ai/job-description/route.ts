import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { requireApiUser } from "@/src/lib/auth/require-api-user";
import { CentralAuthError } from "@/src/lib/auth/central-auth";
import { withCentralAuthErrors } from "@/src/lib/auth/central-auth-response";
import {
  aiErrorResponse,
  requireAiAuth,
  runAiTask,
} from "@/src/lib/ai/ai-store";

const jobDescriptionSchema = z.object({
  title: z.string().trim().min(1).max(200),
  prompt: z.string().trim().min(1).max(4000),
  conversationId: z.string().uuid().optional().nullable(),
});

export const POST = withCentralAuthErrors(async function POST(
  request: NextRequest,
) {
  try {
    const auth = await requireApiUser();
    const unauthorized = requireAiAuth(auth);
    if (!auth) return unauthorized ?? NextResponse.json({ error: "Authentication required." }, { status: 401 });

    const parsed = jobDescriptionSchema.safeParse(
      await request.json().catch(() => null),
    );
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Provide a job title and a short description of the role." },
        { status: 400 },
      );
    }

    const { title, prompt } = parsed.data;
    const { conversationId, answer } = await runAiTask({
      accountId: auth.account.id,
      kind: "job_description",
      userContent: `Job description draft for “${title}”: ${prompt.slice(0, 500)}`,
      conversationId: parsed.data.conversationId ?? null,
      title: `Job description: ${title}`,
      query: [
        "Create a professional, inclusive and practical job description for an employer using Xedruo Career.",
        "Return only the finished job description, with clear sections for role summary, responsibilities, required qualifications, experience and skills.",
        "Do not invent salary, benefits, location, company details, application deadlines or requirements that the employer has not supplied.",
        "Use the employer's notes as the source of truth. Improve clarity and structure without changing the intended role.",
        "",
        `Job title: ${title}`,
        `Employer's notes: ${prompt}`,
      ].join("\n"),
    });

    return NextResponse.json({
      success: true,
      conversationId,
      description: answer,
    });
  } catch (error) {
    if (error instanceof CentralAuthError) throw error;
    const aiError = aiErrorResponse(error);
    if (aiError) return aiError;
    console.error("HIREUO AI job description failed:", error);
    return NextResponse.json(
      { error: "Could not generate the job description. Please try again or write it manually." },
      { status: 502 },
    );
  }
});
