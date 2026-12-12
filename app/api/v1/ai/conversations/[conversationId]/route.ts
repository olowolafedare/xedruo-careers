import { NextRequest, NextResponse } from "next/server";

import { requireApiUser } from "@/src/lib/auth/require-api-user";
import { CentralAuthError } from "@/src/lib/auth/central-auth";
import { withCentralAuthErrors } from "@/src/lib/auth/central-auth-response";
import {
  aiErrorResponse,
  listConversationMessages,
  requireAiAuth,
} from "@/src/lib/ai/ai-store";

export const GET = withCentralAuthErrors(async function GET(
  _request: NextRequest,
  context: { params: Promise<{ conversationId: string }> },
) {
  try {
    const auth = await requireApiUser();
    const unauthorized = requireAiAuth(auth);
    if (!auth) return unauthorized ?? NextResponse.json({ error: "Authentication required." }, { status: 401 });

    const { conversationId } = await context.params;
    const { conversation, messages } = await listConversationMessages(
      conversationId,
      auth.account.id,
    );

    return NextResponse.json({ success: true, conversation, messages });
  } catch (error) {
    if (error instanceof CentralAuthError) throw error;
    const aiError = aiErrorResponse(error);
    if (aiError) return aiError;
    console.error("HIREUO AI conversation load failed:", error);
    return NextResponse.json(
      { error: "Unable to load this AI conversation right now." },
      { status: 500 },
    );
  }
});
