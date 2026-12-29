import "server-only";

import { eq } from "drizzle-orm";

import { writeAudit } from "../admin/audit";
import { getDb } from "../db";
import { candidateProfiles } from "../db/schema";
import { getVerifiedAccountIds } from "./store";

/**
 * The badge vouches for a name, so staff need to see when a verified person changes it.
 * Call it before saving. A problem here never stops the profile from being saved.
 */
export async function noteVerifiedRename(accountId: string, name: unknown) {
  try {
    if (typeof name !== "string" || !(await getVerifiedAccountIds([accountId])).size) return;
    const [before] = await getDb().select({ name: candidateProfiles.fullName }).from(candidateProfiles).where(eq(candidateProfiles.accountId, accountId)).limit(1);
    if (!before?.name || before.name === name) return;
    await writeAudit({ actorAccountId: accountId, action: "profile.renamed", entityType: "account", entityId: accountId, details: { was: before.name, name } });
  } catch (error) {
    console.error("Profile rename was not logged:", error);
  }
}
