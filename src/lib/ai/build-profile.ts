import "server-only";

import { randomUUID } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";

import { getDb } from "../db";
import {
  candidateAwards,
  candidateCertifications,
  candidateDocuments,
  candidateEducationRecords,
  candidateLanguages,
  candidateProfessionalActivities,
  candidateProfiles,
  candidateProjects,
  candidateSkillRecords,
  candidateWorkExperiences,
} from "../db/schema";
import { downloadPrivateFile } from "../storage/r2";
import { runAiTask } from "./ai-store";
import { extractResumeText, truncateForPrompt } from "./cv-text";
import {
  buildCvExtractionPrompt,
  CV_EXTRACTION_SCHEMA_VERSION,
  estimateYearsExperience,
  normalizeKeyPart,
  parseExtractedCvProfileDetailed,
  type CvExtractionDiagnostics,
  type ExtractedCvProfile,
} from "./cv-profile-extraction";
import { AiUnavailableError } from "./xedrion-client";

export type CvAiStatus =
  | "uploaded"
  | "extracting_text"
  | "ai_processing"
  | "validating"
  | "saving_profile"
  | "completed"
  | "failed";

export class BuildProfileError extends Error {
  readonly status: number;
  readonly code: string;
  readonly conversationId?: string;
  readonly documentId?: string;
  readonly diagnostics?: CvExtractionDiagnostics;
  readonly upstreamDiagnostics?: AiUnavailableError["diagnostics"];
  readonly requestId?: string | null;
  readonly provider?: string | null;
  readonly model?: string | null;

  constructor(input: {
    status: number;
    code: string;
    message: string;
    conversationId?: string;
    documentId?: string;
    diagnostics?: CvExtractionDiagnostics;
    upstreamDiagnostics?: AiUnavailableError["diagnostics"];
    requestId?: string | null;
    provider?: string | null;
    model?: string | null;
  }) {
    super(input.message);
    this.name = "BuildProfileError";
    this.status = input.status;
    this.code = input.code;
    this.conversationId = input.conversationId;
    this.documentId = input.documentId;
    this.diagnostics = input.diagnostics;
    this.upstreamDiagnostics = input.upstreamDiagnostics;
    this.requestId = input.requestId;
    this.provider = input.provider;
    this.model = input.model;
  }
}

type Db = ReturnType<typeof getDb>;

async function setDocumentStatus(
  documentId: string,
  status: CvAiStatus,
  extra?: { error?: string | null; conversationId?: string | null },
) {
  try {
    const db = getDb();
    await db
      .update(candidateDocuments)
      .set({
        aiStatus: status,
        aiError: extra?.error ?? null,
        ...(extra?.conversationId
          ? { aiConversationId: extra.conversationId }
          : {}),
        ...(status === "completed" ? { aiProcessedAt: new Date() } : {}),
      })
      .where(eq(candidateDocuments.id, documentId));
  } catch (error) {
    console.error("cv_document_status_persistence_failed", JSON.stringify({
      documentId,
      attemptedStatus: status,
      errorName: error instanceof Error ? error.name : "UnknownError",
    }));
  }
}

export async function ensureCandidateProfile(accountId: string) {
  const db = getDb();
  await db
    .insert(candidateProfiles)
    .values({ accountId })
    .onConflictDoNothing({ target: candidateProfiles.accountId });
  const [profile] = await db
    .select()
    .from(candidateProfiles)
    .where(eq(candidateProfiles.accountId, accountId))
    .limit(1);
  if (!profile) throw new Error("Candidate profile could not be created.");
  return profile;
}

function isEmptyValue(value: unknown) {
  return value === null || value === undefined || value === "";
}

function fillEmptyPatch(
  existing: Record<string, unknown>,
  candidate: Record<string, unknown>,
) {
  const patch: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(candidate)) {
    if (!isEmptyValue(value) && isEmptyValue(existing[key])) {
      patch[key] = value;
    }
  }
  return patch;
}

function joinList(values: string[]) {
  const text = values.map((value) => value.trim()).filter(Boolean).join(", ");
  return text || null;
}

type SectionCounts = { inserted: number; updated: number; total: number };

function emptyCounts(): SectionCounts {
  return { inserted: 0, updated: 0, total: 0 };
}

async function applyBasicsPatch(
  db: Db,
  profile: typeof candidateProfiles.$inferSelect,
  extracted: ExtractedCvProfile,
) {
  const locationParts = (extracted.location ?? "")
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);

  const candidate: Record<string, unknown> = {
    fullName: extracted.fullName,
    headline: extracted.headline,
    summary: extracted.summary ?? extracted.careerObjective,
    phone: extracted.phone,
    contactEmail: extracted.email,
    country: extracted.country ?? locationParts[locationParts.length - 1] ?? null,
    state:
      extracted.state ??
      (locationParts.length >= 2 ? locationParts[locationParts.length - 2] : null),
    city:
      extracted.city ??
      (locationParts.length >= 3 ? locationParts[0] : locationParts[0] ?? null),
    linkedinUrl: extracted.linkedinUrl,
    githubUrl: extracted.githubUrl,
    portfolioUrl:
      extracted.portfolioUrl ??
      extracted.otherLinks.find((link) => link.includes("portfolio")) ??
      null,
    websiteUrl:
      extracted.websiteUrl ??
      extracted.otherLinks.find((link) => link.includes("github") === false) ??
      null,
    yearsExperience:
      extracted.yearsExperience ?? estimateYearsExperience(extracted.workExperience),
  };

  const patch = fillEmptyPatch(
    profile as unknown as Record<string, unknown>,
    candidate,
  );
  const changed = Object.keys(patch).length > 0;

  await db
    .update(candidateProfiles)
    .set({
      ...patch,
      onboardingCompleted: true,
      updatedAt: new Date(),
    })
    .where(eq(candidateProfiles.id, profile.id));

  return changed;
}

export async function saveExtractedCvProfile(input: {
  accountId: string;
  documentId: string;
  extracted: ExtractedCvProfile;
}) {
  const db = getDb();
  const { extracted } = input;
  const profile = await ensureCandidateProfile(input.accountId);
  const profileId = profile.id;

  const basicsUpdated = await applyBasicsPatch(db, profile, extracted);

  const counts = {
    workExperience: emptyCounts(),
    education: emptyCounts(),
    skills: emptyCounts(),
    certifications: emptyCounts(),
    projects: emptyCounts(),
    languages: emptyCounts(),
    awards: emptyCounts(),
    activities: emptyCounts(),
  };

  // Work experience -------------------------------------------------------
  {
    const existing = await db
      .select()
      .from(candidateWorkExperiences)
      .where(eq(candidateWorkExperiences.profileId, profileId));
    const byKey = new Map(
      existing.map((row) => [
        [
          normalizeKeyPart(row.company),
          normalizeKeyPart(row.title),
          row.startDate ?? "",
        ].join("|"),
        row,
      ]),
    );
    for (const [index, item] of extracted.workExperience.entries()) {
      const values = {
        company: item.company as string,
        title: item.title,
        employmentType: item.employmentType,
        location: item.location,
        startDate: item.startDate,
        endDate: item.endDate,
        isCurrent: item.isCurrent,
        responsibilities: item.responsibilities,
        achievements: item.achievements,
        technologies: joinList(item.technologies),
        sortOrder: index,
        sourceDocumentId: input.documentId,
      };
      const key = [
        normalizeKeyPart(item.company),
        normalizeKeyPart(item.title),
        item.startDate ?? "",
      ].join("|");
      const found = byKey.get(key);
      counts.workExperience.total++;
      if (found) {
        const patch = fillEmptyPatch(
          found as unknown as Record<string, unknown>,
          values as unknown as Record<string, unknown>,
        );
        if (item.isCurrent && !found.isCurrent) patch.isCurrent = true;
        if (Object.keys(patch).length) {
          await db
            .update(candidateWorkExperiences)
            .set({ ...patch, updatedAt: new Date() })
            .where(eq(candidateWorkExperiences.id, found.id));
          counts.workExperience.updated++;
        }
      } else {
        const [inserted] = await db
          .insert(candidateWorkExperiences)
          .values({ profileId, ...values })
          .onConflictDoNothing()
          .returning({ id: candidateWorkExperiences.id });
        if (inserted) counts.workExperience.inserted++;
        else counts.workExperience.updated++;
      }
    }
  }

  // Education -------------------------------------------------------------
  {
    const existing = await db
      .select()
      .from(candidateEducationRecords)
      .where(eq(candidateEducationRecords.profileId, profileId));
    const byKey = new Map(
      existing.map((row) => [
        [
          normalizeKeyPart(row.institution),
          normalizeKeyPart(row.degree),
          row.startDate ?? "",
        ].join("|"),
        row,
      ]),
    );
    for (const [index, item] of extracted.education.entries()) {
      const values = {
        institution: item.institution as string,
        degree: item.degree,
        qualification: item.qualification,
        fieldOfStudy: item.fieldOfStudy,
        startDate: item.startDate,
        endDate: item.endDate,
        grade: item.grade,
        achievements: item.achievements,
        sortOrder: index,
        sourceDocumentId: input.documentId,
      };
      const key = [
        normalizeKeyPart(item.institution),
        normalizeKeyPart(item.degree),
        item.startDate ?? "",
      ].join("|");
      const found = byKey.get(key);
      counts.education.total++;
      if (found) {
        const patch = fillEmptyPatch(
          found as unknown as Record<string, unknown>,
          values as unknown as Record<string, unknown>,
        );
        if (Object.keys(patch).length) {
          await db
            .update(candidateEducationRecords)
            .set({ ...patch, updatedAt: new Date() })
            .where(eq(candidateEducationRecords.id, found.id));
          counts.education.updated++;
        }
      } else {
        const [inserted] = await db
          .insert(candidateEducationRecords)
          .values({ profileId, ...values })
          .onConflictDoNothing()
          .returning({ id: candidateEducationRecords.id });
        if (inserted) counts.education.inserted++;
        else counts.education.updated++;
      }
    }
  }

  // Skills ----------------------------------------------------------------
  {
    const existing = await db
      .select()
      .from(candidateSkillRecords)
      .where(eq(candidateSkillRecords.profileId, profileId));
    const byKey = new Map(
      existing.map((row) => [
        [normalizeKeyPart(row.name), normalizeKeyPart(row.category)].join("|"),
        row,
      ]),
    );
    for (const [index, item] of extracted.skills.entries()) {
      const values = {
        name: item.name as string,
        category: item.category,
        proficiency: item.proficiency,
        evidence: item.evidence,
        sortOrder: index,
        sourceDocumentId: input.documentId,
      };
      const key = [normalizeKeyPart(item.name), normalizeKeyPart(item.category)].join("|");
      const found = byKey.get(key);
      counts.skills.total++;
      if (found) {
        const patch = fillEmptyPatch(
          found as unknown as Record<string, unknown>,
          values as unknown as Record<string, unknown>,
        );
        if (Object.keys(patch).length) {
          await db
            .update(candidateSkillRecords)
            .set({ ...patch, updatedAt: new Date() })
            .where(eq(candidateSkillRecords.id, found.id));
          counts.skills.updated++;
        }
      } else {
        const [inserted] = await db
          .insert(candidateSkillRecords)
          .values({ profileId, ...values })
          .onConflictDoNothing()
          .returning({ id: candidateSkillRecords.id });
        if (inserted) counts.skills.inserted++;
        else counts.skills.updated++;
      }
    }
  }

  // Certifications --------------------------------------------------------
  {
    const existing = await db
      .select()
      .from(candidateCertifications)
      .where(eq(candidateCertifications.profileId, profileId));
    const byKey = new Map(
      existing.map((row) => [
        [normalizeKeyPart(row.name), normalizeKeyPart(row.issuer)].join("|"),
        row,
      ]),
    );
    for (const [index, item] of extracted.certifications.entries()) {
      const values = {
        name: item.name as string,
        issuer: item.issuer,
        issueDate: item.issueDate,
        expirationDate: item.expirationDate,
        credentialId: item.credentialId,
        credentialUrl: item.credentialUrl,
        sortOrder: index,
        sourceDocumentId: input.documentId,
      };
      const key = [normalizeKeyPart(item.name), normalizeKeyPart(item.issuer)].join("|");
      const found = byKey.get(key);
      counts.certifications.total++;
      if (found) {
        const patch = fillEmptyPatch(
          found as unknown as Record<string, unknown>,
          values as unknown as Record<string, unknown>,
        );
        if (Object.keys(patch).length) {
          await db
            .update(candidateCertifications)
            .set({ ...patch, updatedAt: new Date() })
            .where(eq(candidateCertifications.id, found.id));
          counts.certifications.updated++;
        }
      } else {
        const [inserted] = await db
          .insert(candidateCertifications)
          .values({ profileId, ...values })
          .onConflictDoNothing()
          .returning({ id: candidateCertifications.id });
        if (inserted) counts.certifications.inserted++;
        else counts.certifications.updated++;
      }
    }
  }

  // Projects --------------------------------------------------------------
  {
    const existing = await db
      .select()
      .from(candidateProjects)
      .where(eq(candidateProjects.profileId, profileId));
    const byKey = new Map(
      existing.map((row) => [
        [normalizeKeyPart(row.name), row.startDate ?? ""].join("|"),
        row,
      ]),
    );
    for (const [index, item] of extracted.projects.entries()) {
      const values = {
        name: item.name as string,
        description: item.description,
        role: item.role,
        technologies: joinList(item.technologies),
        startDate: item.startDate,
        endDate: item.endDate,
        url: item.url,
        githubUrl: item.githubUrl,
        achievements: item.achievements,
        sortOrder: index,
        sourceDocumentId: input.documentId,
      };
      const key = [normalizeKeyPart(item.name), item.startDate ?? ""].join("|");
      const found = byKey.get(key);
      counts.projects.total++;
      if (found) {
        const patch = fillEmptyPatch(
          found as unknown as Record<string, unknown>,
          values as unknown as Record<string, unknown>,
        );
        if (Object.keys(patch).length) {
          await db
            .update(candidateProjects)
            .set({ ...patch, updatedAt: new Date() })
            .where(eq(candidateProjects.id, found.id));
          counts.projects.updated++;
        }
      } else {
        const [inserted] = await db
          .insert(candidateProjects)
          .values({ profileId, ...values })
          .onConflictDoNothing()
          .returning({ id: candidateProjects.id });
        if (inserted) counts.projects.inserted++;
        else counts.projects.updated++;
      }
    }
  }

  // Languages -------------------------------------------------------------
  {
    const existing = await db
      .select()
      .from(candidateLanguages)
      .where(eq(candidateLanguages.profileId, profileId));
    const byKey = new Map(
      existing.map((row) => [normalizeKeyPart(row.name), row]),
    );
    for (const [index, item] of extracted.languages.entries()) {
      const values = {
        name: item.name as string,
        proficiency: item.proficiency,
        sortOrder: index,
        sourceDocumentId: input.documentId,
      };
      const key = normalizeKeyPart(item.name);
      const found = byKey.get(key);
      counts.languages.total++;
      if (found) {
        const patch = fillEmptyPatch(
          found as unknown as Record<string, unknown>,
          values as unknown as Record<string, unknown>,
        );
        if (Object.keys(patch).length) {
          await db
            .update(candidateLanguages)
            .set({ ...patch, updatedAt: new Date() })
            .where(eq(candidateLanguages.id, found.id));
          counts.languages.updated++;
        }
      } else {
        const [inserted] = await db
          .insert(candidateLanguages)
          .values({ profileId, ...values })
          .onConflictDoNothing()
          .returning({ id: candidateLanguages.id });
        if (inserted) counts.languages.inserted++;
        else counts.languages.updated++;
      }
    }
  }

  // Awards ----------------------------------------------------------------
  {
    const existing = await db
      .select()
      .from(candidateAwards)
      .where(eq(candidateAwards.profileId, profileId));
    const byKey = new Map(
      existing.map((row) => [
        [normalizeKeyPart(row.name), row.date ?? ""].join("|"),
        row,
      ]),
    );
    for (const [index, item] of extracted.awards.entries()) {
      const values = {
        name: item.name as string,
        issuer: item.issuer,
        date: item.date,
        description: item.description,
        sortOrder: index,
        sourceDocumentId: input.documentId,
      };
      const key = [normalizeKeyPart(item.name), item.date ?? ""].join("|");
      const found = byKey.get(key);
      counts.awards.total++;
      if (found) {
        const patch = fillEmptyPatch(
          found as unknown as Record<string, unknown>,
          values as unknown as Record<string, unknown>,
        );
        if (Object.keys(patch).length) {
          await db
            .update(candidateAwards)
            .set({ ...patch, updatedAt: new Date() })
            .where(eq(candidateAwards.id, found.id));
          counts.awards.updated++;
        }
      } else {
        const [inserted] = await db
          .insert(candidateAwards)
          .values({ profileId, ...values })
          .onConflictDoNothing()
          .returning({ id: candidateAwards.id });
        if (inserted) counts.awards.inserted++;
        else counts.awards.updated++;
      }
    }
  }

  // Publications / professional activities --------------------------------
  {
    const existing = await db
      .select()
      .from(candidateProfessionalActivities)
      .where(eq(candidateProfessionalActivities.profileId, profileId));
    const byKey = new Map(
      existing.map((row) => [
        [normalizeKeyPart(row.kind), normalizeKeyPart(row.title)].join("|"),
        row,
      ]),
    );
    for (const [index, item] of extracted.activities.entries()) {
      const kind = (item.kind ?? "other").toLowerCase();
      const values = {
        kind,
        title: item.title as string,
        organization: item.organization,
        date: item.date,
        description: item.description,
        url: item.url,
        sortOrder: index,
        sourceDocumentId: input.documentId,
      };
      const key = [normalizeKeyPart(kind), normalizeKeyPart(item.title)].join("|");
      const found = byKey.get(key);
      counts.activities.total++;
      if (found) {
        const patch = fillEmptyPatch(
          found as unknown as Record<string, unknown>,
          values as unknown as Record<string, unknown>,
        );
        if (Object.keys(patch).length) {
          await db
            .update(candidateProfessionalActivities)
            .set({ ...patch, updatedAt: new Date() })
            .where(eq(candidateProfessionalActivities.id, found.id));
          counts.activities.updated++;
        }
      } else {
        const [inserted] = await db
          .insert(candidateProfessionalActivities)
          .values({ profileId, ...values })
          .onConflictDoNothing()
          .returning({ id: candidateProfessionalActivities.id });
        if (inserted) counts.activities.inserted++;
        else counts.activities.updated++;
      }
    }
  }

  const [updatedProfile] = await db
    .select()
    .from(candidateProfiles)
    .where(eq(candidateProfiles.id, profileId))
    .limit(1);

  return { profile: updatedProfile ?? profile, counts, basicsUpdated };
}

export async function buildProfileFromResume(input: {
  accountId: string;
  documentId?: string | null;
}) {
  const startedAt = Date.now();
  const requestId = randomUUID();
  let stage = "document_lookup";
  const db = getDb();
  const rows = await db
    .select()
    .from(candidateDocuments)
    .where(
      and(
        eq(candidateDocuments.accountId, input.accountId),
        eq(candidateDocuments.documentType, "resume"),
      ),
    )
    .orderBy(desc(candidateDocuments.createdAt));

  const document =
    rows.find((row) => row.id === input.documentId) ??
    (input.documentId ? null : rows[0]);

  if (!document) {
    throw new BuildProfileError({
      status: 404,
      code: "no_document",
      message:
        "No CV was found for your account. Upload your CV first, then build your profile.",
    });
  }

  console.info("cv_profile_build_stage", JSON.stringify({
    requestId,
    documentId: document.id,
    stage: "document_selected",
    elapsedMs: Date.now() - startedAt,
  }));

  try {
    stage = "text_retrieval";
    await setDocumentStatus(document.id, "extracting_text");
    const bytes = await downloadPrivateFile(document.objectKey);
    const text = await extractResumeText(bytes, document.mimeType);

    if (!text.trim()) {
      await setDocumentStatus(document.id, "failed", {
        error: "no_readable_text",
      });
      throw new BuildProfileError({
        status: 422,
        code: "no_readable_text",
        message:
          "We could not extract readable text from that file. If it is a scanned PDF, please upload a text-based PDF or DOCX instead.",
        documentId: document.id,
      });
    }

    console.info("cv_profile_build_stage", JSON.stringify({
      requestId,
      documentId: document.id,
      stage: "text_extracted",
      extractedTextLength: text.length,
      extractedWordCount: (text.match(/[\p{L}\p{N}]+/gu) ?? []).length,
      extractedControlCharacterCount: (text.match(/[\p{Cc}\p{Cf}]/gu) ?? []).length,
      elapsedMs: Date.now() - startedAt,
    }));

    stage = "provider_request";
    await setDocumentStatus(document.id, "ai_processing");
    const cvText = truncateForPrompt(text, 24000);
    console.info("cv_profile_build_stage", JSON.stringify({
      requestId,
      documentId: document.id,
      stage: "provider_request",
      promptTextLength: cvText.length,
      elapsedMs: Date.now() - startedAt,
    }));
    // Dedicated structured-extraction task in Xedrion (contract v1): strict
    // JSON generation + internal validation, no web search, no answer cache.
    // Retry after any failure re-enters here with the same saved documentId,
    // so the CV is re-extracted/re-submitted without a re-upload or duplicates.
    const {
      conversationId,
      answer,
      provider,
      model,
      requestId: upstreamRequestId,
      schemaVersion,
    } =
      await runAiTask({
        accountId: input.accountId,
        kind: "profile_extract",
        userContent:
          "Build my HIREUO profile from my uploaded CV. Save the extracted information to my profile.",
        title: "CV profile build",
        context: { documentId: document.id },
        responseMode: "code",
        query: buildCvExtractionPrompt(cvText),
        extraction: {
          cvText,
          documentId: document.id,
          requestId,
          timeoutMs: 110000,
        },
      });

    stage = "response_validation";
    console.info("cv_profile_build_stage", JSON.stringify({
      requestId: upstreamRequestId || requestId,
      documentId: document.id,
      conversationId,
      stage: "xedrion_response_received",
      provider,
      model,
      schemaVersion,
      responseLength: answer.length,
      elapsedMs: Date.now() - startedAt,
    }));
    await setDocumentStatus(document.id, "validating", { conversationId });
    const parsed = parseExtractedCvProfileDetailed(answer);
    if (!parsed.ok) {
      // Field-level diagnostics for operators; never includes CV text or keys.
      console.error(
        "cv_extraction_validation_failed",
        JSON.stringify({
          requestId: upstreamRequestId || requestId,
          provider,
          model,
          schemaVersionExpected: CV_EXTRACTION_SCHEMA_VERSION,
          schemaVersionReceived:
            schemaVersion ?? parsed.diagnostics.schemaVersionReceived,
          stage: parsed.diagnostics.stage,
          truncated: parsed.diagnostics.truncated,
          responseLength: parsed.diagnostics.responseLength,
          errors: parsed.diagnostics.errors,
          documentId: document.id,
          conversationId,
          elapsedMs: Date.now() - startedAt,
        }),
      );
      await setDocumentStatus(document.id, "failed", {
        error: "invalid_ai_response",
        conversationId,
      });
      throw new BuildProfileError({
        status: 502,
        code: "invalid_ai_response",
        message:
          "Xedrion AI returned a response we could not validate. Your CV is saved — please retry, or complete your profile manually.",
        conversationId,
        documentId: document.id,
        diagnostics: parsed.diagnostics,
        requestId: upstreamRequestId || requestId,
        provider,
        model,
      });
    }
    const extracted = parsed.data;

    stage = "profile_persistence";
    console.info("cv_profile_build_stage", JSON.stringify({
      requestId: upstreamRequestId || requestId,
      documentId: document.id,
      conversationId,
      stage,
      elapsedMs: Date.now() - startedAt,
    }));
    await setDocumentStatus(document.id, "saving_profile", { conversationId });
    const saved = await saveExtractedCvProfile({
      accountId: input.accountId,
      documentId: document.id,
      extracted,
    });

    await setDocumentStatus(document.id, "completed", { conversationId });
    console.info("cv_profile_build_stage", JSON.stringify({
      requestId: upstreamRequestId || requestId,
      documentId: document.id,
      conversationId,
      stage: "completed",
      profileSaved: true,
      elapsedMs: Date.now() - startedAt,
    }));

    return {
      documentId: document.id,
      conversationId,
      requestId: upstreamRequestId || requestId,
      provider,
      model,
      profile: saved.profile,
      counts: saved.counts,
      basicsUpdated: saved.basicsUpdated,
      extracted,
    };
  } catch (error) {
    if (error instanceof BuildProfileError) throw error;
    if (error instanceof AiUnavailableError) {
      console.error("cv_profile_build_upstream_failed", JSON.stringify({
        requestId: error.diagnostics?.requestId || requestId,
        documentId: document.id,
        stage,
        elapsedMs: Date.now() - startedAt,
        errorCode: error.code,
        upstreamStatus: error.diagnostics?.status,
        upstreamCode: error.diagnostics?.upstreamCode,
        provider: error.diagnostics?.provider,
        model: error.diagnostics?.model,
        upstreamStage: error.diagnostics?.stage,
        errorName: error.diagnostics?.errorName,
        responseJsonParsed: error.diagnostics?.responseJsonParsed,
        responseReceived: error.diagnostics?.responseReceived,
        validationErrors: error.diagnostics?.validationErrors,
        providerAttempts: error.diagnostics?.providerAttempts,
      }));
      await setDocumentStatus(document.id, "failed", {
        error: error.code,
      });
      throw new BuildProfileError({
        status: error.code === "not_configured" ? 503 : 502,
        code: error.code,
        message: error.message,
        documentId: document.id,
        upstreamDiagnostics: error.diagnostics,
        requestId: error.diagnostics?.requestId || requestId,
        provider: error.diagnostics?.provider,
        model: error.diagnostics?.model,
      });
    }
    console.error("cv_profile_build_failed", JSON.stringify({
      requestId,
      documentId: document.id,
      stage,
      elapsedMs: Date.now() - startedAt,
      errorName: error instanceof Error ? error.name : "UnknownError",
    }));
    await setDocumentStatus(document.id, "failed", {
      error: "processing_failed",
    });
    throw error;
  }
}
