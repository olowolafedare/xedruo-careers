import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";

import { getDb } from "../../../../../lib/db";
import {
  candidateDocuments,
  candidateProfiles,
  hireuoJobCompatibility,
  jobs,
} from "../../../../../lib/db/schema";
import { requireApiUser } from "../../../../../lib/auth/require-api-user";
import {
  buildCandidateProfileFromCv,
  buildJobInput,
  computeCompatibility,
  type CompatibilityResult,
} from "../../../../../lib/ai/job-matching-service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function parseQuery(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  return {
    accountId: searchParams.get("accountId") || undefined,
    jobId: searchParams.get("jobId") || undefined,
    forceRefresh: searchParams.get("forceRefresh") || undefined,
  };
}

async function fetchCandidateProfile(accountId: string) {
  const db = getDb();
  const [profile] = await db
    .select()
    .from(candidateProfiles)
    .where(eq(candidateProfiles.accountId, accountId))
    .limit(1);

  const [cvDoc] = await db
    .select()
    .from(candidateDocuments)
    .where(
      and(
        eq(candidateDocuments.accountId, accountId),
        eq(candidateDocuments.documentType, "resume"),
      ),
    )
    .orderBy(desc(candidateDocuments.createdAt))
    .limit(1);

  let cvExtraction: Record<string, unknown> | null = null;
  if (cvDoc && cvDoc.aiStatus === "completed" && cvDoc.extractedData) {
    cvExtraction =
      typeof cvDoc.extractedData === "object" && cvDoc.extractedData !== null
        ? (cvDoc.extractedData as Record<string, unknown>)
        : null;
  }

  return buildCandidateProfileFromCv({
    cvExtraction: cvExtraction ?? {},
    profile: profile
      ? {
          fullName: profile.fullName ?? null,
          headline: profile.headline ?? null,
          summary: profile.summary ?? null,
          yearsExperience: profile.yearsExperience ?? null,
        }
      : null,
  });
}

export async function GET(request: NextRequest) {
  const auth = requireApiUser();
  if (auth) return auth;

  const { accountId, jobId, forceRefresh } = parseQuery(request);
  if (!accountId || !jobId) {
    return NextResponse.json(
      { error: "accountId and jobId query parameters are required." },
      { status: 400 },
    );
  }

  const db = getDb();
  const [job] = await db.select().from(jobs).where(eq(jobs.id, jobId)).limit(1);
  if (!job) {
    return NextResponse.json({ error: "Job not found." }, { status: 404 });
  }

  const candidateProfile = await fetchCandidateProfile(accountId);

  const result = await computeCompatibility({
    accountId,
    jobId,
    job: buildJobInput(job),
    candidateProfile,
    forceRefresh: forceRefresh === "true",
  });

  return NextResponse.json({
    accountId: result.accountId,
    jobId: result.jobId,
    score: result.score,
    fromCache: result.fromCache,
    provider: result.provider,
    model: result.model,
  });
}

export async function POST(request: NextRequest) {
  const auth = requireApiUser();
  if (auth) return auth;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Request body must be an object." }, { status: 400 });
  }
  const b = body as Record<string, unknown>;
  const accountId = typeof b.accountId === "string" ? b.accountId : undefined;
  const jobId = typeof b.jobId === "string" ? b.jobId : undefined;
  if (!accountId || !jobId) {
    return NextResponse.json(
      { error: "accountId and jobId are required." },
      { status: 400 },
    );
  }

  const db = getDb();
  const [job] = await db.select().from(jobs).where(eq(jobs.id, jobId)).limit(1);
  if (!job) {
    return NextResponse.json({ error: "Job not found." }, { status: 404 });
  }

  const candidateProfile = await fetchCandidateProfile(accountId);

  const result = await computeCompatibility({
    accountId,
    jobId,
    job: buildJobInput(job),
    candidateProfile,
    forceRefresh: b.forceRefresh === true,
  });

  return NextResponse.json({
    accountId: result.accountId,
    jobId: result.jobId,
    score: result.score,
    fromCache: result.fromCache,
    provider: result.provider,
    model: result.model,
  });
}
