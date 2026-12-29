import "server-only";

import { headers } from "next/headers";

import { getDb } from "../db";
import { auditLogs } from "../db/schema";

/** Adds a line to the activity log. Never put document contents or tokens in details. */
export async function writeAudit(entry: {
  actorAccountId: string | null;
  action: string;
  entityType: string;
  entityId: string;
  details?: Record<string, unknown>;
}) {
  const requestHeaders = await headers();
  await getDb().insert(auditLogs).values({
    ...entry,
    ipAddress:
      requestHeaders.get("cf-connecting-ip") ??
      requestHeaders.get("x-forwarded-for")?.split(",")[0]?.trim() ??
      null,
    userAgent: requestHeaders.get("user-agent")?.slice(0, 300) ?? null,
  });
}
