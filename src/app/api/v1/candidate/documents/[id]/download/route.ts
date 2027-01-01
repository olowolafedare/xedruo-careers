import { NextRequest, NextResponse } from "next/server";
import { and, eq, isNull } from "drizzle-orm";

import { getDb } from "@/src/lib/db";
import { orIfMissing } from "@/src/lib/db/missing-table";
import {
  applicationDocuments,
  applications,
  candidateDocuments,
  candidateProfiles,
  companyMemberships,
  jobs,
} from "@/src/lib/db/schema";
import { requireApiUser } from "@/src/lib/auth/require-api-user";
import { CentralAuthError } from "@/src/lib/auth/central-auth";
import { withCentralAuthErrors } from "@/src/lib/auth/central-auth-response";
import { createPrivateFileUrl } from "@/src/lib/storage/r2";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RECRUITER_ROLES = ["owner", "admin", "hr_manager", "recruiter"];

export const GET = withCentralAuthErrors(async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireApiUser();

    if (!auth) {
      return NextResponse.json(
        { error: "Authentication required" },
        { status: 401 },
      );
    }

    const { id } = await params;

    if (!UUID_PATTERN.test(id)) {
      return NextResponse.json({ error: "Document not found" }, { status: 404 });
    }

    const db = getDb();

    const [document] = await db
      .select()
      .from(candidateDocuments)
      .where(eq(candidateDocuments.id, id))
      .limit(1);

    if (!document) {
      return NextResponse.json({ error: "Document not found" }, { status: 404 });
    }

    let canView = document.accountId === auth.account.id;

    if (!canView) {
      const [membership] = await db
        .select({
          companyId: companyMemberships.companyId,
          role: companyMemberships.role,
        })
        .from(companyMemberships)
        .where(
          and(
            eq(companyMemberships.accountId, auth.account.id),
            eq(companyMemberships.status, "active"),
          ),
        )
        .limit(1);

      if (membership && RECRUITER_ROLES.includes(membership.role)) {
        const [candidateApplication] = await db
          .select({ id: applications.id })
          .from(applications)
          .innerJoin(jobs, eq(applications.jobId, jobs.id))
          .where(
            and(
              eq(applications.candidateAccountId, document.accountId),
              eq(jobs.companyId, membership.companyId),
              isNull(jobs.providerId),
            ),
          )
          .limit(1);

        if (candidateApplication) {
          const [profile] = await db
            .select({ discoverable: candidateProfiles.discoverable })
            .from(candidateProfiles)
            .where(eq(candidateProfiles.accountId, document.accountId))
            .limit(1);

          const [sent] = await orIfMissing(
            db
              .select({ id: applicationDocuments.id })
              .from(applicationDocuments)
              .innerJoin(applications, eq(applicationDocuments.applicationId, applications.id))
              .innerJoin(jobs, eq(applications.jobId, jobs.id))
              .where(
                and(
                  eq(applicationDocuments.documentId, document.id),
                  eq(jobs.companyId, membership.companyId),
                  isNull(jobs.providerId),
                ),
              )
              .limit(1),
            [],
          );

          // A private profile keeps the document vault closed, but the hiring team can still
          // read a resume and every file sent with an application to them. ID documents and
          // files made for other employers are never shown.
          canView =
            Boolean(sent) ||
            document.documentType === "resume" ||
            (document.documentType === "certificate" && profile?.discoverable === true);
        }
      }
    }

    if (!canView) {
      return NextResponse.json(
        { error: "You are not authorized to view this document" },
        { status: 403 },
      );
    }

    const url = await createPrivateFileUrl(document.objectKey, {
      downloadName: document.originalName,
    });

    const response = NextResponse.redirect(url, 302);
    response.headers.set("Cache-Control", "private, no-store");

    return response;
  } catch (error) {
    if (error instanceof CentralAuthError) throw error;
    console.error("Candidate document download failed:", error);

    return NextResponse.json(
      { error: "Unable to download document." },
      { status: 500 },
    );
  }
});
