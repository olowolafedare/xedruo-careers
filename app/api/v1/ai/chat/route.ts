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

const chatSchema = z.object({
  message: z.string().trim().min(1).max(4000),
  conversationId: z.string().uuid().optional().nullable(),
});

export const POST = withCentralAuthErrors(async function POST(
  request: NextRequest,
) {
  try {
    const auth = await requireApiUser();
    const unauthorized = requireAiAuth(auth);
    if (!auth) return unauthorized ?? NextResponse.json({ error: "Authentication required." }, { status: 401 });

    const parsed = chatSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Please enter a message for the AI assistant." },
        { status: 400 },
      );
    }

    const { conversationId, answer } = await runAiTask({
      accountId: auth.account.id,
      kind: "chat",
      userContent: parsed.data.message,
      query: [
        "You are the Xedrion AI assistant inside HIREUO (Xedruo Careers).",
        "Help with career, CV, job application, interview preparation, and hiring questions. Be concise, practical, and honest. Never invent facts about the user, a job, or a company. AI output is a draft the user must review.",
        "",
        parsed.data.message,
      ].join("\n"),
      conversationId: parsed.data.conversationId ?? null,
      title: parsed.data.message.slice(0, 80),
    });

    return NextResponse.json({
      success: true,
      conversationId,
      reply: answer,
      message: answer,
    });
  } catch (error) {
    if (error instanceof CentralAuthError) throw error;
    const aiError = aiErrorResponse(error);
    if (aiError) return aiError;
    console.error("HIREUO AI chat failed:", error);
    return NextResponse.json(
      { error: "Xedrion AI is unavailable right now. Please try again later." },
      { status: 502 },
    );
  }
});
