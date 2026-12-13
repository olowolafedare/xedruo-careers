import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { requireApiUser } from "@/src/lib/auth/require-api-user";
import { CentralAuthError } from "@/src/lib/auth/central-auth";
import { withCentralAuthErrors } from "@/src/lib/auth/central-auth-response";
import { buildProfileFromResume, BuildProfileError } from "@/src/lib/ai/build-profile";
import {
  aiErrorResponse,
  requireAiAuth,
} from "@/src/lib/ai/ai-store";

const extractSchema = z.object({
  documentId: z.string().uuid().optional().nullable(),
});

export const POST = withCentralAuthErrors(async function POST(
  request: NextRequest,
) {
  try {
    const auth = await requireApiUser();
    const unauthorized = requireAiAuth(auth);
    if (!auth)
      return (
        unauthorized ??
        NextResponse.json({ error: "Authentication required." }, { status: 401 })
      );

    const body = await request.json().catch(() => ({}));
    const parsed = extractSchema.safeParse(body ?? {});
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid resume selection." },
        { status: 400 },
      );
    }

    const result = await buildProfileFromResume({
      accountId: auth.account.id,
      documentId: parsed.data.documentId ?? null,
    });

    return NextResponse.json({
      success: true,
      conversationId: result.conversationId,
      documentId: result.documentId,
      profile: result.profile,
      extracted: result.extracted,
      counts: result.counts,
      needsReview: true,
      note: "Extracted information was saved to your profile. Review and edit any section at any time.",
    });
  } catch (error) {
    if (error instanceof CentralAuthError) throw error;
    if (error instanceof BuildProfileError) {
      return NextResponse.json(
        {
          error: error.message,
          code: error.code,
          conversationId: error.conversationId,
          documentId: error.documentId,
        },
        { status: error.status },
      );
    }
    const aiError = aiErrorResponse(error);
    if (aiError) return aiError;
    console.error("HIREUO AI profile build failed:", error);
    return NextResponse.json(
      {
        error:
          "Could not build your profile from your CV right now. Your CV is saved and you can retry or complete your profile manually.",
      },
      { status: 502 },
    );
  }
});
