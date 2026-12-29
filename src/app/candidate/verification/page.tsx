import type { Metadata } from "next";
import { eq } from "drizzle-orm";

import { VerificationPage } from "@/src/features/verification/verification-page";
import { requireUser } from "@/src/lib/auth/require-user";
import { getDb } from "@/src/lib/db";
import { candidateProfiles } from "@/src/lib/db/schema";

export const metadata: Metadata = { title: "Verification" };

export default async function CandidateVerificationPage({ searchParams }: { searchParams: Promise<{ payment?: string | string[] }> }) {
  const [{ payment }, { account, user }] = await Promise.all([searchParams, requireUser("/candidate/verification")]);
  const [profile] = await getDb().select({ name: candidateProfiles.fullName }).from(candidateProfiles).where(eq(candidateProfiles.accountId, account.id)).limit(1);
  return <VerificationPage subject={{ accountId: account.id }} name={profile?.name || "Your name"} hasEmail={Boolean(account.email ?? user.email)} payment={typeof payment === "string" ? payment : ""} />;
}
