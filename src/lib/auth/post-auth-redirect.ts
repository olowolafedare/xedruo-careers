import "server-only";

import { eq } from "drizzle-orm";

import { getDb } from "../db";
import { candidateProfiles } from "../db/schema";
import { getSafeAuthReturnTo } from "./safe-return-to";

const ONBOARDING_DESTINATION = "/applicant";
const COMPLETED_PROFILE_DESTINATION = "/candidate/profile";

export async function resolvePostAuthDestination(
  accountId: string,
  returnTo: unknown,
): Promise<string> {
  const intended = getSafeAuthReturnTo(returnTo);

  if (intended !== ONBOARDING_DESTINATION) {
    return intended;
  }

  try {
    const db = getDb();
    const [profile] = await db
      .select({ onboardingCompleted: candidateProfiles.onboardingCompleted })
      .from(candidateProfiles)
      .where(eq(candidateProfiles.accountId, accountId))
      .limit(1);

    if (profile?.onboardingCompleted) {
      return COMPLETED_PROFILE_DESTINATION;
    }
  } catch {
    
  }

  return ONBOARDING_DESTINATION;
}
