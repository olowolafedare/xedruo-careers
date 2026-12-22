import { NextRequest, NextResponse } from "next/server";
import { eq, inArray } from "drizzle-orm";

import { getDb } from "../../../../../../lib/db";
import { jobs } from "../../../../../../lib/db/schema";
import { requireApiUser } from "../../../../../../lib/auth/require-api-user";
import {
  buildJobInput,
  computeBatchCompatibility,
  loadCandidateProfileForMatching,
} from "../../../../../../lib/ai/job-matching-service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MAX_BATCH_JOBS = 20;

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
  if (!accountId) {
    return NextResponse.json({ error: "accountId is required." }, { status: 400 });
  }

  const jobIds = Array.isArray(b.jobIds)
    ? b.jobIds.filter((id): id is string => typeof id === "string")
    : [];
  if (!jobIds.length) {
    return NextResponse.json({ error: "jobIds must be a non-empty array." }, { status: 400 });
  }
  if (jobIds.length > MAX_BATCH_JOBS) {
    return NextResponse.json(
      { error: `jobIds exceeds the ${MAX_BATCH_JOBS} item limit.` },
      { status: 400 },
    );
  }

  const db = getDb();
  const jobRows = await db
    .select()
    .from(jobs)
    .where(inArray(jobs.id, jobIds));
  if (!jobRows.length) {
    return NextResponse.json({ error: "No matching jobs found." }, { status: 404 });
  }

  const candidateProfile = await loadCandidateProfileForMatching(accountId);

  const results = await computeBatchCompatibility({
    accountId,
    jobs: jobRows.map(buildJobInput),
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
    accountId,
    results,
  });
}
