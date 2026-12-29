import { NextResponse, type NextRequest } from "next/server";
import { eq } from "drizzle-orm";

import { isUuid } from "@/src/features/admin/format";
import { writeAudit } from "@/src/lib/admin/audit";
import { withCentralAuthErrors } from "@/src/lib/auth/central-auth-response";
import { requireStaffApi } from "@/src/lib/auth/staff-api";
import { getDb } from "@/src/lib/db";
import { badgeDocuments } from "@/src/lib/db/schema";
import { createPrivateFileUrl } from "@/src/lib/storage/r2";

/** Opens an ID card or certificate. The view is logged before the link is given out. */
export const GET = withCentralAuthErrors(async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { response, accountId } = await requireStaffApi("badges.manage");
  if (response) return response;
  const { id } = await params;
  const [document] = isUuid(id) ? await getDb().select().from(badgeDocuments).where(eq(badgeDocuments.id, id)).limit(1) : [];
  if (!document) return NextResponse.json({ error: "Document not found" }, { status: 404 });
  try {
    await writeAudit({ actorAccountId: accountId, action: "badge.document_opened", entityType: "badge_application", entityId: document.applicationId, details: { file: document.kind.replaceAll("_", " ") } });
    const redirect = NextResponse.redirect(await createPrivateFileUrl(document.objectKey), 302);
    redirect.headers.set("Cache-Control", "private, no-store");
    redirect.headers.set("Referrer-Policy", "no-referrer");
    return redirect;
  } catch (error) {
    console.error("Badge document could not be opened:", error);
    return NextResponse.json({ error: "This file can't be opened right now" }, { status: 500 });
  }
});
