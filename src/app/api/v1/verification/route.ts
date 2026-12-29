import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { and, eq, inArray } from "drizzle-orm";

import { findSubject } from "@/src/features/verification/subject";
import { writeAudit } from "@/src/lib/admin/audit";
import { getSiteSettings } from "@/src/lib/admin/settings";
import { CentralAuthError } from "@/src/lib/auth/central-auth";
import { withCentralAuthErrors } from "@/src/lib/auth/central-auth-response";
import { requireApiUser } from "@/src/lib/auth/require-api-user";
import { isPaystackReady } from "@/src/lib/badges/paystack";
import { addBusinessDays, detectDocumentType, isBadgePlan } from "@/src/lib/badges/rules";
import { applicationBelongsTo, getCurrentBadge } from "@/src/lib/badges/store";
import { getDb } from "@/src/lib/db";
import { badgeApplications, badgeDocuments, type BadgeDocumentKind, type BadgePlan } from "@/src/lib/db/schema";
import { deletePrivateFile, uploadPrivateFile } from "@/src/lib/storage/r2";

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const files: Record<BadgeDocumentKind, string> = {
  id_front: "The front of the ID card",
  id_back: "The back of the ID card",
  business_certificate: "The CAC certificate",
  supporting: "The other proof",
};
const limits = { legalName: 160, registrationNumber: 60, address: 300, link: 300, contactEmail: 254, statement: 1500 } as const;

const problem = (error: string, status = 400) => NextResponse.json({ error }, { status });

/** Sends in the badge form: an invited person's answer, a paid request, or a corrected form. */
export const POST = withCentralAuthErrors(async function POST(request: NextRequest) {
  const uploaded: string[] = [];
  try {
    const auth = await requireApiUser();
    if (!auth) return problem("Sign in again to continue.", 401);
    if (Number(request.headers.get("content-length") ?? 0) > MAX_FILE_SIZE * 4 + 100_000) return problem("The files are too large. Each one can be up to 5 MB.", 413);
    const form = await request.formData().catch(() => null);
    if (!form) return problem("The form could not be read. Try again.");

    const { subject, error } = await findSubject(form.get("subject"), auth.account.id);
    if (!subject) return problem(error, 403);
    if (await getCurrentBadge(subject)) return problem("You already have the blue badge.", 409);

    const text = Object.fromEntries(Object.keys(limits).map((name) => [name, String(form.get(name) ?? "").trim() || null])) as Record<keyof typeof limits, string | null>;
    for (const [name, limit] of Object.entries(limits)) {
      if ((text[name as keyof typeof limits]?.length ?? 0) > limit) return problem("One of your answers is too long.");
    }
    if (text.link && !/^https?:\/\/\S+$/i.test(text.link)) return problem("The link must start with http:// or https://");
    if (text.contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text.contactEmail)) return problem("Check the contact email.");
    if (form.get("agree") !== "on") return problem("Confirm that the details are yours and true.");

    const db = getDb();
    const settings = (await getSiteSettings()).badges;
    const [open] = await db
      .select()
      .from(badgeApplications)
      .where(and(applicationBelongsTo(subject), inArray(badgeApplications.status, ["invited", "awaiting_payment", "submitted", "information_requested"])))
      .limit(1);
    if (open?.status === "submitted") return problem("Your request is already being reviewed.", 409);
    if (open?.status === "awaiting_payment") return problem("Finish the payment for your request, or cancel it first.", 409);

    const plan = form.get("plan");
    if (!open) {
      if (!settings.paidEnabled) return problem("The badge is by invitation only at the moment.", 403);
      if (!isBadgePlan(plan) || !settings[subject.companyId ? "company" : "account"][plan]) return problem("Choose a plan.");
      if (!isPaystackReady() && !settings.transferInstructions) return problem("Payment isn't available yet. Try again later.", 503);
      if (!text.contactEmail && !auth.account.email && !auth.user.email) return problem("Add a contact email for your receipt.");
    }
    const invited = open?.route === "invited";
    if (invited && !text.legalName) return problem(subject.companyId ? "Enter the registered business name." : "Enter your full legal name.");
    if (invited && subject.companyId && !text.registrationNumber) return problem("Enter the CAC or registration number.");

    const existing = open ? await db.select().from(badgeDocuments).where(eq(badgeDocuments.applicationId, open.id)) : [];
    const chosen: { kind: BadgeDocumentKind; name: string; body: Buffer; mime: string; extension: string }[] = [];
    for (const kind of Object.keys(files) as BadgeDocumentKind[]) {
      const file = form.get(kind);
      if (!(file instanceof File) || file.size === 0) continue;
      if (file.size > MAX_FILE_SIZE) return problem(`${files[kind]} is larger than 5 MB.`);
      const body = Buffer.from(await file.arrayBuffer());
      const type = detectDocumentType(body);
      if (!type) return problem(`${files[kind]} must be a JPG, PNG, WebP or PDF file.`);
      chosen.push({ kind, name: file.name.slice(0, 200) || "file", body, ...type });
    }
    const has = (kind: BadgeDocumentKind) => [...chosen, ...existing].some((file) => file.kind === kind);
    if (!has("id_front")) return problem("Upload a photo of a real ID card. The badge can't be given without it.");
    if (invited && subject.companyId && !has("business_certificate")) return problem("Upload the CAC certificate.");

    const applicationId = open?.id ?? randomUUID();
    const documents: (typeof badgeDocuments.$inferInsert)[] = [];
    for (const file of chosen) {
      const objectKey = `badge-documents/${applicationId}/${randomUUID()}.${file.extension}`;
      await uploadPrivateFile({ key: objectKey, body: file.body, contentType: file.mime });
      uploaded.push(objectKey);
      documents.push({ applicationId, kind: file.kind, originalName: file.name, objectKey, mimeType: file.mime, sizeBytes: file.body.length });
    }

    const now = new Date();
    const answers = { ...text, submittedBy: auth.account.id, updatedAt: now };
    const inReview = { status: "submitted" as const, submittedAt: now, reviewDueAt: addBusinessDays(now, settings.reviewDays) };
    if (open) {
      if (documents.length) await db.insert(badgeDocuments).values(documents);
      const [sent] = await db
        .update(badgeApplications)
        .set({ ...answers, ...inReview })
        .where(and(eq(badgeApplications.id, open.id), inArray(badgeApplications.status, ["invited", "information_requested"])))
        .returning({ id: badgeApplications.id });
      if (!sent) {
        if (documents.length) await db.delete(badgeDocuments).where(inArray(badgeDocuments.objectKey, uploaded));
        throw new Error("The badge request changed while the form was being sent.");
      }
    } else {
      await db.batch([
        db.insert(badgeApplications).values({ id: applicationId, accountId: subject.accountId ?? null, companyId: subject.companyId ?? null, route: "paid", status: "awaiting_payment", plan: plan as BadgePlan, ...answers }),
        db.insert(badgeDocuments).values(documents),
      ]);
    }
    // The request is saved from here on, so its files must stay.
    uploaded.length = 0;
    const replaced = existing.filter((old) => documents.some((file) => file.kind === old.kind));
    if (replaced.length) {
      await db.delete(badgeDocuments).where(inArray(badgeDocuments.id, replaced.map(({ id }) => id)));
      await Promise.all(replaced.map(({ objectKey }) => deletePrivateFile(objectKey).catch((cause) => console.error("Old badge file was not deleted:", cause))));
    }
    await writeAudit({ actorAccountId: auth.account.id, action: "badge.requested", entityType: "badge_application", entityId: applicationId });
    return NextResponse.json({ status: open ? "submitted" : "awaiting_payment" });
  } catch (error) {
    await Promise.all(uploaded.map((key) => deletePrivateFile(key).catch(() => undefined)));
    if (error instanceof CentralAuthError) throw error;
    console.error("Badge request failed:", error);
    return problem("Your request could not be saved. Try again in a moment.", 500);
  }
});
