import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";

import { getDb } from "../../../../../lib/db";
import { jobs } from "../../../../../lib/db/schema";
import { requireApiUser } from "../../../../../lib/auth/require-api-user";
import {
  buildJobInput,
  computeCompatibility,
  loadCandidateProfileForMatching,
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

  const candidateProfile = await loadCandidateProfileForMatching(accountId);

  const result = await computeCompatibility({
    accountId,
    jobId,
    job: buildJobInput(job),
    candidateProfile: candidateProfile ?? {
      fullName: null,
      headline: null,
      summary: null,
      yearsExperience: null,
      skills: [],
      workExperience: [],
      education: [],
      certifications: [],
    },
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

  const candidateProfile = await loadCandidateProfileForMatching(accountId);

  const result = await computeCompatibility({
    accountId,
    jobId,
    job: buildJobInput(job),
    candidateProfile: candidateProfile ?? {
      fullName: null,
      headline: null,
      summary: null,
      yearsExperience: null,
      skills: [],
      workExperience: [],
      education: [],
      certifications: [],
    },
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
