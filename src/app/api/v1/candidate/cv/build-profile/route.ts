import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";

import { getDb } from "../../../../../../lib/db";
import { candidateDocuments } from "../../../../../../lib/db/schema";
import { requireApiUser } from "../../../../../../lib/auth/require-api-user";
import { CentralAuthError } from "../../../../../../lib/auth/central-auth";
import { withCentralAuthErrors } from "../../../../../../lib/auth/central-auth-response";
import {
  buildProfileFromResume,
  BuildProfileError,
} from "../../../../../../lib/ai/build-profile";
import { aiErrorResponse } from "../../../../../../lib/ai/ai-store";
import { invalidateCompatibility } from "../../../../../../lib/ai/job-matching-service";

const buildSchema = z.object({
  documentId: z.string().uuid().optional().nullable(),
});

export const POST = withCentralAuthErrors(async function POST(
  request: NextRequest,
) {
  try {
    const auth = await requireApiUser();
    if (!auth) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 },
      );
    }

    const body = await request.json().catch(() => ({}));
    const parsed = buildSchema.safeParse(body ?? {});
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid CV selection." },
        { status: 400 },
      );
    }

    const result = await buildProfileFromResume({
      accountId: auth.account.id,
      documentId: parsed.data.documentId ?? null,
    });
    // Old match scores were based on the previous CV.
    await invalidateCompatibility({ accountId: auth.account.id }).catch(() => undefined);

    return NextResponse.json({
      success: true,
      documentId: result.documentId,
      conversationId: result.conversationId,
      requestId: result.requestId,
      provider: result.provider,
      model: result.model,
      status: "completed" as const,
      profile: result.profile,
      counts: result.counts,
    });
  } catch (error) {
    if (error instanceof CentralAuthError) throw error;
    if (error instanceof BuildProfileError) {
      return NextResponse.json(
        {
          success: false,
          error: error.message,
          code: error.code,
          status: "failed",
          conversationId: error.conversationId,
          documentId: error.documentId,
          requestId: error.requestId,
          provider: error.provider,
          model: error.model,
          diagnostics: error.upstreamDiagnostics
            ? {
                stage: error.upstreamDiagnostics.stage,
                upstreamStatus: error.upstreamDiagnostics.status,
                upstreamCode: error.upstreamDiagnostics.upstreamCode,
                provider: error.upstreamDiagnostics.provider,
                model: error.upstreamDiagnostics.model,
                elapsedMs: error.upstreamDiagnostics.elapsedMs,
                responseJsonParsed: error.upstreamDiagnostics.responseJsonParsed,
                responseReceived: error.upstreamDiagnostics.responseReceived,
                responseTruncated: error.upstreamDiagnostics.responseTruncated,
                jsonParsed: error.upstreamDiagnostics.jsonParsed,
                schemaValidated: error.upstreamDiagnostics.schemaValidated,
                validationErrors: error.upstreamDiagnostics.validationErrors,
                providerAttempts: error.upstreamDiagnostics.providerAttempts,
              }
            : error.diagnostics,
        },
        { status: error.status },
      );
    }
    const aiError = aiErrorResponse(error);
    if (aiError) return aiError;
    console.error("Candidate CV profile build failed:", error);
    return NextResponse.json(
      {
        success: false,
        error:
          "We could not build your profile right now. Your CV is saved safely — please retry in a moment.",
        status: "failed",
      },
      { status: 502 },
    );
  }
});

export const GET = withCentralAuthErrors(async function GET(
  request: NextRequest,
) {
  try {
    const auth = await requireApiUser();
    if (!auth) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 },
      );
    }

    const documentId = request.nextUrl.searchParams.get("documentId");
    const db = getDb();
    const rows = await db
      .select({
        id: candidateDocuments.id,
        originalName: candidateDocuments.originalName,
        aiStatus: candidateDocuments.aiStatus,
        aiError: candidateDocuments.aiError,
        aiProcessedAt: candidateDocuments.aiProcessedAt,
        createdAt: candidateDocuments.createdAt,
      })
      .from(candidateDocuments)
      .where(
        and(
          eq(candidateDocuments.accountId, auth.account.id),
          eq(candidateDocuments.documentType, "resume"),
        ),
      )
      .orderBy(desc(candidateDocuments.createdAt));

    const document =
      rows.find((row) => row.id === documentId) ??
      (documentId ? null : rows[0]);

    if (!document) {
      return NextResponse.json(
        { success: true, status: "uploaded", document: null },
      );
    }

    return NextResponse.json({
      success: true,
      status: document.aiStatus,
      document,
    });
  } catch (error) {
    if (error instanceof CentralAuthError) throw error;
    console.error("Candidate CV status retrieval failed:", error);
    return NextResponse.json(
      { error: "Unable to retrieve CV processing status." },
      { status: 500 },
    );
  }
});
