import { NextRequest, NextResponse } from "next/server";
import { and, asc, eq } from "drizzle-orm";

import { getDb } from "../../../../../../lib/db";
import {
  candidateAwards,
  candidateCertifications,
  candidateEducationRecords,
  candidateLanguages,
  candidateProfessionalActivities,
  candidateProfiles,
  candidateProjects,
  candidateSkillRecords,
  candidateWorkExperiences,
} from "../../../../../../lib/db/schema";
import { requireApiUser } from "../../../../../../lib/auth/require-api-user";
import { CentralAuthError } from "../../../../../../lib/auth/central-auth";
import { withCentralAuthErrors } from "../../../../../../lib/auth/central-auth-response";
import { ensureCandidateProfile } from "../../../../../../lib/ai/build-profile";
import { invalidateCompatibility } from "../../../../../../lib/ai/job-matching-service";

type Db = ReturnType<typeof getDb>;
type Row = Record<string, unknown>;

type FieldSpec = {
  name: string;
  max?: number;
  required?: boolean;
  kind?: "string" | "boolean";
};

const SECTION_FIELDS: Record<string, FieldSpec[]> = {
  workExperience: [
    { name: "company", max: 200, required: true },
    { name: "title", max: 200 },
    { name: "employmentType", max: 80 },
    { name: "location", max: 200 },
    { name: "startDate", max: 40 },
    { name: "endDate", max: 40 },
    { name: "isCurrent", kind: "boolean" },
    { name: "responsibilities", max: 4000 },
    { name: "achievements", max: 4000 },
    { name: "technologies", max: 2000 },
  ],
  education: [
    { name: "institution", max: 250, required: true },
    { name: "degree", max: 200 },
    { name: "qualification", max: 200 },
    { name: "fieldOfStudy", max: 200 },
    { name: "startDate", max: 40 },
    { name: "endDate", max: 40 },
    { name: "grade", max: 100 },
    { name: "achievements", max: 3000 },
  ],
  skills: [
    { name: "name", max: 120, required: true },
    { name: "category", max: 80 },
    { name: "proficiency", max: 60 },
    { name: "evidence", max: 500 },
  ],
  certifications: [
    { name: "name", max: 250, required: true },
    { name: "issuer", max: 200 },
    { name: "issueDate", max: 40 },
    { name: "expirationDate", max: 40 },
    { name: "credentialId", max: 120 },
    { name: "credentialUrl", max: 500 },
  ],
  projects: [
    { name: "name", max: 250, required: true },
    { name: "description", max: 3000 },
    { name: "role", max: 150 },
    { name: "technologies", max: 2000 },
    { name: "startDate", max: 40 },
    { name: "endDate", max: 40 },
    { name: "url", max: 500 },
    { name: "githubUrl", max: 500 },
    { name: "achievements", max: 3000 },
  ],
  languages: [
    { name: "name", max: 80, required: true },
    { name: "proficiency", max: 80 },
  ],
  awards: [
    { name: "name", max: 250, required: true },
    { name: "issuer", max: 200 },
    { name: "date", max: 40 },
    { name: "description", max: 2000 },
  ],
  activities: [
    { name: "kind", max: 60 },
    { name: "title", max: 250, required: true },
    { name: "organization", max: 200 },
    { name: "date", max: 40 },
    { name: "description", max: 2000 },
    { name: "url", max: 500 },
  ],
};

const SECTION_NAMES = Object.keys(SECTION_FIELDS);

function sanitizeValues(
  input: unknown,
  specs: FieldSpec[],
  mode: "create" | "patch",
): { values: Row } | { error: string } {
  if (!input || typeof input !== "object") {
    return { error: "Entry details are required." };
  }
  const source = input as Record<string, unknown>;
  const values: Row = {};

  for (const spec of specs) {
    const provided = spec.name in source;
    if (mode === "patch" && !provided) continue;

    if (spec.kind === "boolean") {
      values[spec.name] = Boolean(source[spec.name]);
      continue;
    }

    const raw = source[spec.name];
    const text = typeof raw === "string" ? raw.trim() : "";
    if (spec.required && !text) {
      return { error: `“${spec.name}” is required.` };
    }
    if (spec.max && text.length > spec.max) {
      return { error: `One field is too long (max ${spec.max} characters).` };
    }
    values[spec.name] = text || null;
  }

  if (mode === "create") {
    for (const spec of specs) {
      if (spec.kind !== "boolean" && !(spec.name in values)) {
        values[spec.name] = null;
      }
    }
    if (!("kind" in values) && specs.some((s) => s.name === "kind")) {
      values.kind = "other";
    }
  }

  return { values };
}

async function loadAllSections(db: Db, profileId: string) {
  const [
    workExperience,
    education,
    skills,
    certifications,
    projects,
    languages,
    awards,
    activities,
  ] = await Promise.all([
    db
      .select()
      .from(candidateWorkExperiences)
      .where(eq(candidateWorkExperiences.profileId, profileId))
      .orderBy(asc(candidateWorkExperiences.sortOrder)),
    db
      .select()
      .from(candidateEducationRecords)
      .where(eq(candidateEducationRecords.profileId, profileId))
      .orderBy(asc(candidateEducationRecords.sortOrder)),
    db
      .select()
      .from(candidateSkillRecords)
      .where(eq(candidateSkillRecords.profileId, profileId))
      .orderBy(asc(candidateSkillRecords.sortOrder)),
    db
      .select()
      .from(candidateCertifications)
      .where(eq(candidateCertifications.profileId, profileId))
      .orderBy(asc(candidateCertifications.sortOrder)),
    db
      .select()
      .from(candidateProjects)
      .where(eq(candidateProjects.profileId, profileId))
      .orderBy(asc(candidateProjects.sortOrder)),
    db
      .select()
      .from(candidateLanguages)
      .where(eq(candidateLanguages.profileId, profileId))
      .orderBy(asc(candidateLanguages.sortOrder)),
    db
      .select()
      .from(candidateAwards)
      .where(eq(candidateAwards.profileId, profileId))
      .orderBy(asc(candidateAwards.sortOrder)),
    db
      .select()
      .from(candidateProfessionalActivities)
      .where(eq(candidateProfessionalActivities.profileId, profileId))
      .orderBy(asc(candidateProfessionalActivities.sortOrder)),
  ]);

  return {
    workExperience,
    education,
    skills,
    certifications,
    projects,
    languages,
    awards,
    activities,
  };
}

async function insertSectionRow(
  db: Db,
  section: string,
  profileId: string,
  values: Row,
  sortOrder: number,
) {
  const base = { profileId, ...values, sortOrder } as never;
  switch (section) {
    case "workExperience":
      return db.insert(candidateWorkExperiences).values(base).returning();
    case "education":
      return db.insert(candidateEducationRecords).values(base).returning();
    case "skills":
      return db.insert(candidateSkillRecords).values(base).returning();
    case "certifications":
      return db.insert(candidateCertifications).values(base).returning();
    case "projects":
      return db.insert(candidateProjects).values(base).returning();
    case "languages":
      return db.insert(candidateLanguages).values(base).returning();
    case "awards":
      return db.insert(candidateAwards).values(base).returning();
    case "activities":
      return db
        .insert(candidateProfessionalActivities)
        .values(base)
        .returning();
    default:
      return [];
  }
}

async function updateSectionRow(
  db: Db,
  section: string,
  profileId: string,
  id: string,
  values: Row,
) {
  const set = { ...values, updatedAt: new Date() };
  switch (section) {
    case "workExperience":
      return db
        .update(candidateWorkExperiences)
        .set(set)
        .where(
          and(
            eq(candidateWorkExperiences.id, id),
            eq(candidateWorkExperiences.profileId, profileId),
          ),
        )
        .returning();
    case "education":
      return db
        .update(candidateEducationRecords)
        .set(set)
        .where(
          and(
            eq(candidateEducationRecords.id, id),
            eq(candidateEducationRecords.profileId, profileId),
          ),
        )
        .returning();
    case "skills":
      return db
        .update(candidateSkillRecords)
        .set(set)
        .where(
          and(
            eq(candidateSkillRecords.id, id),
            eq(candidateSkillRecords.profileId, profileId),
          ),
        )
        .returning();
    case "certifications":
      return db
        .update(candidateCertifications)
        .set(set)
        .where(
          and(
            eq(candidateCertifications.id, id),
            eq(candidateCertifications.profileId, profileId),
          ),
        )
        .returning();
    case "projects":
      return db
        .update(candidateProjects)
        .set(set)
        .where(
          and(
            eq(candidateProjects.id, id),
            eq(candidateProjects.profileId, profileId),
          ),
        )
        .returning();
    case "languages":
      return db
        .update(candidateLanguages)
        .set(set)
        .where(
          and(
            eq(candidateLanguages.id, id),
            eq(candidateLanguages.profileId, profileId),
          ),
        )
        .returning();
    case "awards":
      return db
        .update(candidateAwards)
        .set(set)
        .where(
          and(
            eq(candidateAwards.id, id),
            eq(candidateAwards.profileId, profileId),
          ),
        )
        .returning();
    case "activities":
      return db
        .update(candidateProfessionalActivities)
        .set(set)
        .where(
          and(
            eq(candidateProfessionalActivities.id, id),
            eq(candidateProfessionalActivities.profileId, profileId),
          ),
        )
        .returning();
    default:
      return [];
  }
}

async function deleteSectionRow(
  db: Db,
  section: string,
  profileId: string,
  id: string,
) {
  switch (section) {
    case "workExperience":
      return db
        .delete(candidateWorkExperiences)
        .where(
          and(
            eq(candidateWorkExperiences.id, id),
            eq(candidateWorkExperiences.profileId, profileId),
          ),
        )
        .returning({ id: candidateWorkExperiences.id });
    case "education":
      return db
        .delete(candidateEducationRecords)
        .where(
          and(
            eq(candidateEducationRecords.id, id),
            eq(candidateEducationRecords.profileId, profileId),
          ),
        )
        .returning({ id: candidateEducationRecords.id });
    case "skills":
      return db
        .delete(candidateSkillRecords)
        .where(
          and(
            eq(candidateSkillRecords.id, id),
            eq(candidateSkillRecords.profileId, profileId),
          ),
        )
        .returning({ id: candidateSkillRecords.id });
    case "certifications":
      return db
        .delete(candidateCertifications)
        .where(
          and(
            eq(candidateCertifications.id, id),
            eq(candidateCertifications.profileId, profileId),
          ),
        )
        .returning({ id: candidateCertifications.id });
    case "projects":
      return db
        .delete(candidateProjects)
        .where(
          and(
            eq(candidateProjects.id, id),
            eq(candidateProjects.profileId, profileId),
          ),
        )
        .returning({ id: candidateProjects.id });
    case "languages":
      return db
        .delete(candidateLanguages)
        .where(
          and(
            eq(candidateLanguages.id, id),
            eq(candidateLanguages.profileId, profileId),
          ),
        )
        .returning({ id: candidateLanguages.id });
    case "awards":
      return db
        .delete(candidateAwards)
        .where(
          and(
            eq(candidateAwards.id, id),
            eq(candidateAwards.profileId, profileId),
          ),
        )
        .returning({ id: candidateAwards.id });
    case "activities":
      return db
        .delete(candidateProfessionalActivities)
        .where(
          and(
            eq(candidateProfessionalActivities.id, id),
            eq(candidateProfessionalActivities.profileId, profileId),
          ),
        )
        .returning({ id: candidateProfessionalActivities.id });
    default:
      return [];
  }
}

function badRequest(message: string) {
  return NextResponse.json({ success: false, error: message }, { status: 400 });
}

export const GET = withCentralAuthErrors(async function GET() {
  try {
    const auth = await requireApiUser();
    if (!auth) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 },
      );
    }
    const db = getDb();
    const profile = await ensureCandidateProfile(auth.account.id);
    const sections = await loadAllSections(db, profile.id);
    return NextResponse.json({ success: true, profile, sections });
  } catch (error) {
    if (error instanceof CentralAuthError) throw error;
    console.error("Candidate profile sections retrieval failed:", error);
    return NextResponse.json(
      { error: "Unable to load your profile sections." },
      { status: 500 },
    );
  }
});

export const POST = withCentralAuthErrors(async function POST(
  request: NextRequest,
) {
  try {
    const auth = await requireApiUser();
    if (!auth) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 },
      );
    }

    const body = await request.json().catch(() => null);
    const section = typeof body?.section === "string" ? body.section : "";
    if (!SECTION_NAMES.includes(section)) return badRequest("Unknown profile section.");

    const sanitized = sanitizeValues(body?.values, SECTION_FIELDS[section], "create");
    if ("error" in sanitized) return badRequest(sanitized.error);

    const db = getDb();
    const profile = await ensureCandidateProfile(auth.account.id);
    const sections = await loadAllSections(db, profile.id);
    const currentRows = sections[section as keyof typeof sections] as Row[];
    const sortOrder =
      currentRows.reduce((max, row) => {
        const value = typeof row.sortOrder === "number" ? row.sortOrder : 0;
        return Math.max(max, value);
      }, -1) + 1;

    let inserted;
    try {
      inserted = await insertSectionRow(db, section, profile.id, sanitized.values, sortOrder);
    } catch {
      return NextResponse.json(
        {
          success: false,
          error: "A similar entry already exists in this section. Edit the existing entry instead.",
        },
        { status: 409 },
      );
    }
    if (!inserted.length) {
      return NextResponse.json(
        { success: false, error: "A similar entry already exists in this section." },
        { status: 409 },
      );
    }

    await db
      .update(candidateProfiles)
      .set({ updatedAt: new Date() })
      .where(eq(candidateProfiles.id, profile.id));

    await invalidateCompatibility({ accountId: auth.account.id }).catch(() => undefined);

    return NextResponse.json(
      { success: true, entry: inserted[0] },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof CentralAuthError) throw error;
    console.error("Candidate profile section creation failed:", error);
    return NextResponse.json(
      { error: "Unable to save this entry." },
      { status: 500 },
    );
  }
});

export const PATCH = withCentralAuthErrors(async function PATCH(
  request: NextRequest,
) {
  try {
    const auth = await requireApiUser();
    if (!auth) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 },
      );
    }

    const body = await request.json().catch(() => null);
    const section = typeof body?.section === "string" ? body.section : "";
    const id = typeof body?.id === "string" ? body.id : "";
    if (!SECTION_NAMES.includes(section) || !id) {
      return badRequest("A valid section and entry are required.");
    }

    const sanitized = sanitizeValues(body?.values, SECTION_FIELDS[section], "patch");
    if ("error" in sanitized) return badRequest(sanitized.error);
    if (!Object.keys(sanitized.values).length) {
      return badRequest("No changes provided.");
    }

    const db = getDb();
    const profile = await ensureCandidateProfile(auth.account.id);
    let updated;
    try {
      updated = await updateSectionRow(db, section, profile.id, id, sanitized.values);
    } catch {
      return NextResponse.json(
        {
          success: false,
          error: "This entry conflicts with another entry in the same section.",
        },
        { status: 409 },
      );
    }
    if (!updated.length) {
      return NextResponse.json(
        { success: false, error: "Entry not found." },
        { status: 404 },
      );
    }

    await db
      .update(candidateProfiles)
      .set({ updatedAt: new Date() })
      .where(eq(candidateProfiles.id, profile.id));

    await invalidateCompatibility({ accountId: auth.account.id }).catch(() => undefined);

    return NextResponse.json({ success: true, entry: updated[0] });
  } catch (error) {
    if (error instanceof CentralAuthError) throw error;
    console.error("Candidate profile section update failed:", error);
    return NextResponse.json(
      { error: "Unable to update this entry." },
      { status: 500 },
    );
  }
});

export const DELETE = withCentralAuthErrors(async function DELETE(
  request: NextRequest,
) {
  try {
    const auth = await requireApiUser();
    if (!auth) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 },
      );
    }

    const body = await request.json().catch(() => null);
    const section = typeof body?.section === "string" ? body.section : "";
    const id = typeof body?.id === "string" ? body.id : "";
    if (!SECTION_NAMES.includes(section) || !id) {
      return badRequest("A valid section and entry are required.");
    }

    const db = getDb();
    const profile = await ensureCandidateProfile(auth.account.id);
    const deleted = await deleteSectionRow(db, section, profile.id, id);
    if (!deleted.length) {
      return NextResponse.json(
        { success: false, error: "Entry not found." },
        { status: 404 },
      );
    }

    await db
      .update(candidateProfiles)
      .set({ updatedAt: new Date() })
      .where(eq(candidateProfiles.id, profile.id));

    await invalidateCompatibility({ accountId: auth.account.id }).catch(() => undefined);

    return NextResponse.json({ success: true, deleted: true });
  } catch (error) {
    if (error instanceof CentralAuthError) throw error;
    console.error("Candidate profile section deletion failed:", error);
    return NextResponse.json(
      { error: "Unable to remove this entry." },
      { status: 500 },
    );
  }
});
