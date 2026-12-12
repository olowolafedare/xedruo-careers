import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { requireApiUser } from "@/src/lib/auth/require-api-user";
import { CentralAuthError } from "@/src/lib/auth/central-auth";
import { withCentralAuthErrors } from "@/src/lib/auth/central-auth-response";
import {
  aiErrorResponse,
  loadResumeTextForPrompt,
  requireAiAuth,
  runAiTask,
  untrustedBlock,
} from "@/src/lib/ai/ai-store";

const extractSchema = z.object({
  documentId: z.string().uuid().optional().nullable(),
});

const extractedProfileSchema = z.object({
  fullName: z.string().trim().min(1).max(200).nullable().optional(),
  phone: z.string().trim().min(1).max(60).nullable().optional(),
  country: z.string().trim().min(1).max(120).nullable().optional(),
  state: z.string().trim().min(1).max(120).nullable().optional(),
  yearsExperience: z.number().int().min(0).max(80).nullable().optional(),
  workplacePreference: z.string().trim().min(1).max(80).nullable().optional(),
  searchTiming: z.string().trim().min(1).max(80).nullable().optional(),
  skills: z.array(z.string().trim().min(1).max(80)).max(40).optional(),
  summary: z.string().trim().min(1).max(4000).nullable().optional(),
});

function parseExtractedProfile(answer: string) {
  const start = answer.indexOf("{");
  const end = answer.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    const parsed = JSON.parse(answer.slice(start, end + 1));
    const result = extractedProfileSchema.safeParse(parsed);
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

export const POST = withCentralAuthErrors(async function POST(
  request: NextRequest,
) {
  try {
    const auth = await requireApiUser();
    const unauthorized = requireAiAuth(auth);
    if (!auth) return unauthorized ?? NextResponse.json({ error: "Authentication required." }, { status: 401 });

    const body = await request.json().catch(() => ({}));
    const parsed = extractSchema.safeParse(body ?? {});
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid resume selection." },
        { status: 400 },
      );
    }

    const resume = await loadResumeTextForPrompt({
      accountId: auth.account.id,
      documentId: parsed.data.documentId ?? null,
      maxChars: 12000,
    });

    if (!resume) {
      return NextResponse.json(
        { error: "Upload a CV/resume on your profile first, then AI can help extract it." },
        { status: 400 },
      );
    }
    if (!resume.hasText) {
      return NextResponse.json(
        {
          error:
            "We could not extract readable text from that file. If it is a scanned PDF, please upload a text-based PDF or DOCX, or fill your profile manually.",
        },
        { status: 422 },
      );
    }

    const { conversationId, answer } = await runAiTask({
      accountId: auth.account.id,
      kind: "profile_extract",
      userContent: "Extract my profile from my uploaded CV. Review the suggestions before saving anything.",
      title: "CV profile extraction",
      context: { documentId: resume.documentId },
      responseMode: "code",
      query: [
        "Extract a candidate profile from the CV text below. This text was extracted inside HIREUO from the candidate's own uploaded file.",
        "Return ONLY a JSON object with these keys, using null where a value is not stated in the CV: fullName, phone, country, state, yearsExperience (integer years or null), workplacePreference, searchTiming, skills (array of strings), summary (2-3 sentence professional summary written only from facts in the CV).",
        "Never invent employers, dates, qualifications, contact details, or experience that are not in the CV. No markdown, no commentary, JSON only.",
        "",
        untrustedBlock("CV TEXT", resume.text),
      ].join("\n"),
    });

    const profile = parseExtractedProfile(answer);

    return NextResponse.json({
      success: true,
      conversationId,
      documentId: resume.documentId,
      profile,
      text: profile ? undefined : answer,
      needsReview: true,
      note: "AI suggestions only. Nothing was saved to your profile; review and apply the fields you approve.",
    });
  } catch (error) {
    if (error instanceof CentralAuthError) throw error;
    const aiError = aiErrorResponse(error);
    if (aiError) return aiError;
    console.error("HIREUO AI profile extraction failed:", error);
    return NextResponse.json(
      { error: "Could not extract your CV profile right now. You can still complete your profile manually." },
      { status: 502 },
    );
  }
});
