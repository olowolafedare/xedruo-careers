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

const improveSchema = z.object({
  text: z.string().trim().min(1).max(6000),
  goal: z.string().trim().max(500).optional().nullable(),
  conversationId: z.string().uuid().optional().nullable(),
});

export const POST = withCentralAuthErrors(async function POST(
  request: NextRequest,
) {
  try {
    const auth = await requireApiUser();
    const unauthorized = requireAiAuth(auth);
    if (!auth) return unauthorized ?? NextResponse.json({ error: "Authentication required." }, { status: 401 });

    const parsed = improveSchema.safeParse(
      await request.json().catch(() => null),
    );
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Add the profile text you want improved." },
        { status: 400 },
      );
    }

    const { conversationId, answer } = await runAiTask({
      accountId: auth.account.id,
      kind: "profile_improve",
      userContent: parsed.data.text.slice(0, 500),
      conversationId: parsed.data.conversationId ?? null,
      title: "Profile improvement",
      query: [
        "Improve the candidate profile text below for HIREUO. Make it clear, professional, and truthful.",
        "Return only the improved text. Do not invent employers, dates, qualifications, skills, or achievements that are not stated. Do not change the meaning.",
        parsed.data.goal?.trim()
          ? `The candidate's goal: ${parsed.data.goal.trim().slice(0, 500)}`
          : "",
        "",
        parsed.data.text,
      ]
        .filter(Boolean)
        .join("\n"),
    });

    return NextResponse.json({
      success: true,
      conversationId,
      text: answer,
      note: "Draft only. Review before saving to your profile.",
    });
  } catch (error) {
    if (error instanceof CentralAuthError) throw error;
    const aiError = aiErrorResponse(error);
    if (aiError) return aiError;
    console.error("HIREUO AI profile improvement failed:", error);
    return NextResponse.json(
      { error: "Xedrion AI could not improve this text right now." },
      { status: 502 },
    );
  }
});
