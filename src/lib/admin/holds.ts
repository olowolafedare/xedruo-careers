import "server-only";

import { and, eq, isNull } from "drizzle-orm";

import { getDb } from "../db";
import { orIfMissing } from "../db/missing-table";
import { adminHolds } from "../db/schema";

/** The reason staff suspended an account or took down a job, if they did. */
export async function getActiveHold(entityType: "account" | "job", entityId: string) {
  const [hold] = await orIfMissing(
    getDb()
      .select({ id: adminHolds.id, reason: adminHolds.reason, placedAt: adminHolds.placedAt })
      .from(adminHolds)
      .where(
        and(
          eq(adminHolds.entityType, entityType),
          eq(adminHolds.entityId, entityId),
          isNull(adminHolds.liftedAt),
        ),
      )
      .limit(1),
    [],
  );
  return hold ?? null;
}
