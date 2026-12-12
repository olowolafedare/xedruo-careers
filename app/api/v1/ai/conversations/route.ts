import { NextResponse } from "next/server";

import { requireApiUser } from "@/src/lib/auth/require-api-user";
import { CentralAuthError } from "@/src/lib/auth/central-auth";
import { withCentralAuthErrors } from "@/src/lib/auth/central-auth-response";
import {
  aiErrorResponse,
  listOwnedConversations,
  requireAiAuth,
} from "@/src/lib/ai/ai-store";

export const GET = withCentralAuthErrors(async function GET() {
  try {
    const auth = await requireApiUser();
    const unauthorized = requireAiAuth(auth);
    if (!auth) return unauthorized ?? NextResponse.json({ error: "Authentication required." }, { status: 401 });

    const conversations = await listOwnedConversations(auth.account.id, 50);
    return NextResponse.json({ success: true, conversations });
  } catch (error) {
    if (error instanceof CentralAuthError) throw error;
    const aiError = aiErrorResponse(error);
    if (aiError) return aiError;
    console.error("HIREUO AI conversation list failed:", error);
    return NextResponse.json(
      { error: "Unable to load AI conversations right now." },
      { status: 500 },
    );
  }
});
