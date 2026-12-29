
import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";

import { getDb } from "../../../../../lib/db";
import { candidateProfiles } from "../../../../../lib/db/schema";
import { getVerificationEntry } from "@/src/features/verification/entry";
import { noteVerifiedRename } from "@/src/lib/badges/rename";
import { getVerifiedAccountIds } from "@/src/lib/badges/store";
import { requireApiUser } from "../../../../../lib/auth/require-api-user";
import { CentralAuthError } from "../../../../../lib/auth/central-auth";
import { invalidateCompatibility } from "@/src/lib/ai/job-matching-service";
import { withCentralAuthErrors } from "../../../../../lib/auth/central-auth-response";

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

    const [profile] = await db
      .select()
      .from(candidateProfiles)
      .where(eq(candidateProfiles.accountId, auth.account.id))
      .limit(1);

    return NextResponse.json({
      success: true,
      profile: profile ?? null,
      verification: await getVerificationEntry({ accountId: auth.account.id }),
      verified: (await getVerifiedAccountIds([auth.account.id])).size > 0,
      email: auth.user.email ?? auth.account.email ?? null,
    });
  } catch (error) {
    if (error instanceof CentralAuthError) throw error;
    console.error("Candidate profile retrieval failed:", error);

    return NextResponse.json(
      { error: "Unable to retrieve candidate profile." },
      { status: 500 },
    );
  }
});

export const PUT = withCentralAuthErrors(async function PUT(request: NextRequest) {
  try {
    const auth = await requireApiUser();

    if (!auth) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 },
      );
    }

    const body = await request.json().catch(() => null);

    const fullName =
      typeof body?.fullName === "string" ? body.fullName.trim() : "";

    const phone =
      typeof body?.phone === "string" ? body.phone.trim() : "";

    const country =
      typeof body?.country === "string" ? body.country.trim() : "";

    const state =
      typeof body?.state === "string" ? body.state.trim() : "";

    const yearsExperience = body?.yearsExperience;

    const workplacePreference =
      typeof body?.workplacePreference === "string"
        ? body.workplacePreference
        : "";

    const searchTiming =
      typeof body?.searchTiming === "string"
        ? body.searchTiming
        : "";

    const allowedWorkplacePreferences = [
      "remote",
      "hybrid",
      "onsite",
      "any",
    ];

    const allowedSearchTimings = [
      "immediately",
      "within_2_weeks",
      "within_1_month",
      "within_3_months",
      "exploring",
    ];

    if (!fullName || !country || !state) {
      return NextResponse.json(
        { error: "Full name, country, and state are required." },
        { status: 400 },
      );
    }

    if (
      fullName.length > 150 ||
      phone.length > 30 ||
      country.length > 100 ||
      state.length > 100
    ) {
      return NextResponse.json(
        { error: "One or more profile fields are too long." },
        { status: 400 },
      );
    }

    if (
      !Number.isInteger(yearsExperience) ||
      yearsExperience < 0 ||
      yearsExperience > 100
    ) {
      return NextResponse.json(
        { error: "Years of experience must be between 0 and 100." },
        { status: 400 },
      );
    }

    if (!allowedWorkplacePreferences.includes(workplacePreference)) {
      return NextResponse.json(
        { error: "Invalid workplace preference." },
        { status: 400 },
      );
    }

    if (!allowedSearchTimings.includes(searchTiming)) {
      return NextResponse.json(
        { error: "Invalid job search timing." },
        { status: 400 },
      );
    }

    const now = new Date();
    const db = getDb();
    await noteVerifiedRename(auth.account.id, fullName);

    const [profile] = await db
      .insert(candidateProfiles)
      .values({
        accountId: auth.account.id,
        fullName,
        phone: phone || null,
        country,
        state,
        yearsExperience,
        workplacePreference,
        searchTiming,
        onboardingCompleted: true,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: candidateProfiles.accountId,
        set: {
          fullName,
          phone: phone || null,
          country,
          state,
          yearsExperience,
          workplacePreference,
          searchTiming,
          onboardingCompleted: true,
          updatedAt: now,
        },
      })
      .returning();

    // Old match scores were based on the previous details.
    await invalidateCompatibility({ accountId: auth.account.id }).catch(() => undefined);

    return NextResponse.json({
      success: true,
      profile,
    });
  } catch (error) {
    if (error instanceof CentralAuthError) throw error;
    console.error("Candidate profile update failed:", error);

    return NextResponse.json(
      { error: "Unable to save candidate profile." },
      { status: 500 },
    );
  }
});

const PATCH_TEXT_LIMITS: Record<string, number> = {
  fullName: 150,
  headline: 250,
  summary: 4000,
  phone: 30,
  contactEmail: 200,
  country: 100,
  state: 100,
  city: 100,
  linkedinUrl: 500,
  githubUrl: 500,
  portfolioUrl: 500,
  websiteUrl: 500,
};

const PATCH_URL_FIELDS = new Set([
  "linkedinUrl",
  "githubUrl",
  "portfolioUrl",
  "websiteUrl",
]);

export const PATCH = withCentralAuthErrors(async function PATCH(request: NextRequest) {
  try {
    const auth = await requireApiUser();

    if (!auth) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 },
      );
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { error: "Profile details are required." },
        { status: 400 },
      );
    }

    const allowedWorkplacePreferences = ["remote", "hybrid", "onsite", "any"];
    const allowedSearchTimings = [
      "immediately",
      "within_2_weeks",
      "within_1_month",
      "within_3_months",
      "exploring",
    ];

    const patch: Record<string, unknown> = {};

    for (const [field, limit] of Object.entries(PATCH_TEXT_LIMITS)) {
      if (!(field in body)) continue;
      const raw = (body as Record<string, unknown>)[field];
      if (raw === null) {
        patch[field] = null;
        continue;
      }
      if (typeof raw !== "string") {
        return NextResponse.json(
          { error: "One or more profile fields have an invalid type." },
          { status: 400 },
        );
      }
      const value = raw.trim();
      if (value.length > limit) {
        return NextResponse.json(
          { error: "One or more profile fields are too long." },
          { status: 400 },
        );
      }
      if (PATCH_URL_FIELDS.has(field) && value) {
        try {
          const url = new URL(value);
          if (!["http:", "https:"].includes(url.protocol)) throw new Error("bad protocol");
        } catch {
          return NextResponse.json(
            { error: "One profile link is not a valid URL." },
            { status: 400 },
          );
        }
      }
      patch[field] = value || null;
    }

    if ("yearsExperience" in body) {
      const value = (body as Record<string, unknown>).yearsExperience;
      if (value === null) {
        patch.yearsExperience = null;
      } else if (!Number.isInteger(value) || (value as number) < 0 || (value as number) > 100) {
        return NextResponse.json(
          { error: "Years of experience must be between 0 and 100." },
          { status: 400 },
        );
      } else {
        patch.yearsExperience = value;
      }
    }

    if ("workplacePreference" in body) {
      const value = (body as Record<string, unknown>).workplacePreference;
      if (value === null) patch.workplacePreference = null;
      else if (typeof value !== "string" || !allowedWorkplacePreferences.includes(value)) {
        return NextResponse.json(
          { error: "Invalid workplace preference." },
          { status: 400 },
        );
      } else patch.workplacePreference = value;
    }

    if ("searchTiming" in body) {
      const value = (body as Record<string, unknown>).searchTiming;
      if (value === null) patch.searchTiming = null;
      else if (typeof value !== "string" || !allowedSearchTimings.includes(value)) {
        return NextResponse.json(
          { error: "Invalid job search timing." },
          { status: 400 },
        );
      } else patch.searchTiming = value;
    }

    if (!Object.keys(patch).length) {
      return NextResponse.json(
        { error: "No profile changes provided." },
        { status: 400 },
      );
    }

    const now = new Date();
    const db = getDb();
    await noteVerifiedRename(auth.account.id, patch.fullName);

    let [profile] = await db
      .insert(candidateProfiles)
      .values({
        accountId: auth.account.id,
        ...(patch as Record<string, never>),
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: candidateProfiles.accountId,
        set: {
          ...(patch as Record<string, never>),
          updatedAt: now,
        },
      })
      .returning();

    // Filling in the details by hand opens applications, just as uploading a CV does.
    if (!profile.onboardingCompleted && profile.fullName && profile.country && profile.state) {
      [profile] = await db
        .update(candidateProfiles)
        .set({ onboardingCompleted: true })
        .where(eq(candidateProfiles.id, profile.id))
        .returning();
    }

    // Old match scores were based on the previous details.
    await invalidateCompatibility({ accountId: auth.account.id }).catch(() => undefined);

    return NextResponse.json({ success: true, profile });
  } catch (error) {
    if (error instanceof CentralAuthError) throw error;
    console.error("Candidate profile patch failed:", error);

    return NextResponse.json(
      { error: "Unable to save candidate profile." },
      { status: 500 },
    );
  }
});
