import { NextResponse, type NextRequest } from "next/server";
import { and, eq, inArray } from "drizzle-orm";

import { findSubject } from "@/src/features/verification/subject";
import { withCentralAuthErrors } from "@/src/lib/auth/central-auth-response";
import { requireApiUser } from "@/src/lib/auth/require-api-user";
import { applicationBelongsTo } from "@/src/lib/badges/store";
import { getDb } from "@/src/lib/db";
import { badgeApplications, badgeDocuments } from "@/src/lib/db/schema";
import { deletePrivateFile } from "@/src/lib/storage/r2";

/** Turns down an invitation or drops a request that has not been paid for. Its files go too. */
export const POST = withCentralAuthErrors(async function POST(request: NextRequest) {
  const auth = await requireApiUser();
  if (!auth) return NextResponse.json({ error: "Sign in again to continue." }, { status: 401 });
  const body = (await request.json().catch(() => null)) as { subject?: unknown } | null;
  const { subject, error } = await findSubject(body?.subject, auth.account.id);
  if (!subject) return NextResponse.json({ error }, { status: 403 });
  const db = getDb();
  const [cancelled] = await db
    .update(badgeApplications)
    .set({ status: "withdrawn", updatedAt: new Date() })
    .where(and(applicationBelongsTo(subject), inArray(badgeApplications.status, ["invited", "awaiting_payment"])))
    .returning({ id: badgeApplications.id });
  if (!cancelled) return NextResponse.json({ error: "There is nothing to cancel." }, { status: 409 });
  const files = await db.delete(badgeDocuments).where(eq(badgeDocuments.applicationId, cancelled.id)).returning({ key: badgeDocuments.objectKey });
  await Promise.all(files.map(({ key }) => deletePrivateFile(key).catch((cause) => console.error("Badge file was not deleted:", cause))));
  return NextResponse.json({ success: true });
});
