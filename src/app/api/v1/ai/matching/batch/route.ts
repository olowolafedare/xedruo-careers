import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, inArray } from "drizzle-orm";

import { getDb } from "../../../../../../lib/db";
import {
  candidateDocuments,
  candidateProfiles,
  jobs,
} from "../../../../../../lib/db/schema";
import { requireApiUser } from "../../../../../../lib/auth/require-api-user";
import {
  buildCandidateProfileFromCv,
  buildJobInput,
  computeBatchCompatibility,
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

  const candidateProfile = buildCandidateProfileFromCv({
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

  const results = await computeBatchCompatibility({
    accountId,
    jobs: jobRows.map(buildJobInput),
    candidateProfile,
    forceRefresh: b.forceRefresh === true,
  });

  return NextResponse.json({
    accountId,
    results,
  });
}
