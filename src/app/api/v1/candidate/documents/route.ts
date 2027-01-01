import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { and, count, eq, gt } from "drizzle-orm";

import { CentralAuthError } from "@/src/lib/auth/central-auth";
import { withCentralAuthErrors } from "@/src/lib/auth/central-auth-response";
import { requireApiUser } from "@/src/lib/auth/require-api-user";
import { IMAGE_TYPES } from "@/src/lib/applications/form";
import { getDb } from "@/src/lib/db";
import { candidateDocuments } from "@/src/lib/db/schema";
import { detectFileType } from "@/src/lib/storage/file-type";
import { deletePrivateFile, uploadPrivateFile } from "@/src/lib/storage/r2";

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const MAX_UPLOADS_PER_DAY = 60;
const kinds = { resume: "resume", cover_letter: "cover_letter", other: "other" } as const;

function refuse(error: string, status = 400) {
  return NextResponse.json({ error }, { status });
}

/** Saves one file for a job application and answers with its id. */
export const POST = withCentralAuthErrors(async function POST(request: NextRequest) {
  let uploadedKey: string | null = null;
  try {
    const auth = await requireApiUser();
    if (!auth) return refuse("Authentication required", 401);

    const form = await request.formData().catch(() => null);
    const file = form?.get("file");
    const kind = form?.get("kind");
    if (!(file instanceof File)) return refuse("Choose a file.");
    if (typeof kind !== "string" || !Object.hasOwn(kinds, kind)) return refuse("The file could not be read. Try again.");
    if (file.size === 0) return refuse("This file is empty. Choose another.");
    if (file.size > MAX_FILE_SIZE) return refuse("This file is larger than 5 MB. Choose a smaller one.");
    const name = file.name.trim();
    if (!name || name.length > 255 || /[/\\\0\r\n]/.test(name)) return refuse("Rename this file and try again.");

    const bytes = Buffer.from(await file.arrayBuffer());
    const type = detectFileType(name, bytes);
    if (!type || (kind !== "other" && IMAGE_TYPES.includes(type.mime))) return refuse(kind === "other" ? "Use a PDF, Word, JPG or PNG file." : "Use a PDF or Word file.");

    const db = getDb();
    const [recent] = await db.select({ total: count() }).from(candidateDocuments)
      .where(and(eq(candidateDocuments.accountId, auth.account.id), gt(candidateDocuments.createdAt, new Date(Date.now() - 24 * 60 * 60 * 1000))));
    if ((recent?.total ?? 0) >= MAX_UPLOADS_PER_DAY) return refuse("You have uploaded too many files today. Try again tomorrow.", 429);

    const objectKey = `${kind === "resume" ? "candidate-resumes" : "application-documents"}/${auth.account.id}/${randomUUID()}.${type.extension}`;
    await uploadPrivateFile({ key: objectKey, body: bytes, contentType: type.mime });
    uploadedKey = objectKey;
    const [document] = await db.insert(candidateDocuments)
      .values({ accountId: auth.account.id, documentType: kinds[kind as keyof typeof kinds], originalName: name, objectKey, mimeType: type.mime, sizeBytes: file.size })
      .returning({ id: candidateDocuments.id, name: candidateDocuments.originalName, mimeType: candidateDocuments.mimeType, sizeBytes: candidateDocuments.sizeBytes, type: candidateDocuments.documentType });
    return NextResponse.json({ document }, { status: 201 });
  } catch (error) {
    if (uploadedKey) await deletePrivateFile(uploadedKey).catch(() => console.error("An uploaded file could not be removed after an error."));
    if (error instanceof CentralAuthError) throw error;
    console.error("Application document upload failed:", error instanceof Error ? error.name : "unknown error");
    return refuse("We couldn't upload this file. Try again.", 500);
  }
});
