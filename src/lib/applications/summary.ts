import "server-only";

import { asc, eq, sql } from "drizzle-orm";

import { getDb } from "@/src/lib/db";
import { orIfMissing } from "@/src/lib/db/missing-table";
import { applicationDeliveries, applicationDocuments, applicationSubmissions, candidateDocuments } from "@/src/lib/db/schema";

export type ApplicationSummary = Awaited<ReturnType<typeof getApplicationSummary>>;

/** What was sent with an application and how it travelled. Applications from before the form have no submission. */
export async function getApplicationSummary(applicationId: string) {
  const db = getDb();
  const [[submission], [delivery], documents] = await Promise.all([
    orIfMissing(db.select().from(applicationSubmissions).where(eq(applicationSubmissions.applicationId, applicationId)).limit(1), []),
    orIfMissing(db.select({ channel: applicationDeliveries.channel, status: applicationDeliveries.status, target: applicationDeliveries.target, deliveredAt: applicationDeliveries.deliveredAt }).from(applicationDeliveries).where(eq(applicationDeliveries.applicationId, applicationId)).limit(1), []),
    orIfMissing(
      db.select({ id: candidateDocuments.id, label: applicationDocuments.label, name: candidateDocuments.originalName, mimeType: candidateDocuments.mimeType, sizeBytes: candidateDocuments.sizeBytes, type: sql<string>`${candidateDocuments.documentType}::text`, createdAt: candidateDocuments.createdAt })
        .from(applicationDocuments).innerJoin(candidateDocuments, eq(applicationDocuments.documentId, candidateDocuments.id))
        .where(eq(applicationDocuments.applicationId, applicationId)).orderBy(sql`array_position(ARRAY['resume', 'cover_letter', 'requested', 'answer'], ${applicationDocuments.purpose})`, asc(applicationDocuments.label)),
      [],
    ),
  ]);
  return { submission: submission ?? null, delivery: delivery ?? null, documents };
}
