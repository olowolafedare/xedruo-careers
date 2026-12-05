import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";

import { getDb } from "@/src/lib/db";
import { candidateProfiles } from "@/src/lib/db/schema";
import { requireApiUser } from "@/src/lib/auth/require-api-user";
import { CentralAuthError } from "@/src/lib/auth/central-auth";
import { withCentralAuthErrors } from "@/src/lib/auth/central-auth-response";
import {
  uploadProfilePicture,
  createProfilePictureUrl,
  deleteProfilePicture,
} from "@/src/lib/storage/r2";

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB
const PROFILE_PICTURE_FIELD = "profilePicture";

const ALLOWED_TYPES = {
  jpeg: {
    mime: "image/jpeg",
    extension: "jpg",
  },
  jpg: {
    mime: "image/jpeg",
    extension: "jpg",
  },
  png: {
    mime: "image/png",
    extension: "png",
  },
  webp: {
    mime: "image/webp",
    extension: "webp",
  },
} as const;

type ImageExtension = keyof typeof ALLOWED_TYPES;
type ImageValidationResult =
  | { extension: ImageExtension }
  | {
      error: string;
      reason:
        | "unsupported_file_extension"
        | "file_mime_extension_mismatch"
        | "file_exceeds_size_limit";
    };

function getSafeMediaType(value: string | null): string | null {
  if (!value) return null;

  const mediaType = value.split(";", 1)[0].trim().toLowerCase();
  return /^[a-z0-9][a-z0-9!#$&^_.+-]{0,49}\/[a-z0-9][a-z0-9!#$&^_.+-]{0,49}$/.test(
    mediaType,
  )
    ? mediaType
    : "invalid";
}

type SafeUploadError = {
  name: string;
  message: string;
  code?: string;
  statusCode?: number;
  requestId?: string;
  cause?: {
    name: string;
    message: string;
    code?: string;
  };
};

function redactErrorMessage(message: string): string {
  return message
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[redacted-email]")
    .replace(/\+?\d[\d\s().-]{7,}\d/g, "[redacted-phone]")
    .replace(/candidate-pictures\/[^\s"']+/g, "candidate-pictures/[redacted]")
    .replace(/\b(password|token|secret|authorization|access.?key)\b\s*[:=]\s*[^\s,;]+/gi, "$1=[redacted]")
    .replace(/https?:\/\/[^\s"']+/gi, "[redacted-url]")
    .slice(0, 300);
}

function getSafeUploadError(error: unknown): SafeUploadError {
  const value =
    error && typeof error === "object"
      ? (error as Record<string, unknown>)
      : {};
  const message = redactErrorMessage(
    error instanceof Error ? error.message : "Unknown error",
  );
  const originalCause = value.cause;
  const safeCause =
    originalCause && typeof originalCause === "object"
      ? (originalCause as Record<string, unknown>)
      : null;

  return {
    name: error instanceof Error ? error.name : "UnknownError",
    message,
    ...(originalCause !== undefined
      ? {
          cause: {
            name:
              safeCause && typeof safeCause.name === "string"
                ? safeCause.name
                : originalCause instanceof Error
                ? originalCause.name
                : "UnknownCause",
            message: redactErrorMessage(
              safeCause && typeof safeCause.message === "string"
                ? safeCause.message
                : originalCause instanceof Error
                ? originalCause.message
                : typeof originalCause === "string"
                ? originalCause
                : "Cause details unavailable",
            ),
            ...(safeCause && typeof safeCause.code === "string"
              ? { code: safeCause.code }
              : {}),
          },
        }
      : {}),
  };
}

function validateImageFile(file: File): ImageValidationResult {
  const extension = file.name.split(".").pop()?.toLowerCase() as ImageExtension | undefined;

  if (!extension || !(extension in ALLOWED_TYPES)) {
    return {
      error: "Invalid file type. Only JPEG, PNG, and WebP images are allowed.",
      reason: "unsupported_file_extension",
    };
  }

  const allowedType = ALLOWED_TYPES[extension];
  if (file.type !== allowedType.mime) {
    return {
      error: "File type does not match extension. Please upload a valid image file.",
      reason: "file_mime_extension_mismatch",
    };
  }

  if (file.size > MAX_FILE_SIZE) {
    return {
      error: "File size exceeds 5 MB limit.",
      reason: "file_exceeds_size_limit",
    };
  }

  return { extension };
}

function rejectUpload(
  reason: string,
  error: string,
  metadata: Record<string, string | number | boolean | null> = {},
) {
  console.warn("Candidate profile picture upload rejected", {
    reason,
    ...metadata,
  });

  return NextResponse.json({ error, code: reason }, { status: 400 });
}

async function generateObjectKey(accountId: string, extension: ImageExtension): Promise<string> {
  const uuid = randomUUID();
  const timestamp = Date.now();
  return `candidate-pictures/${accountId}/${timestamp}-${uuid}.${extension}`;
}

async function deleteExistingPicture(db: ReturnType<typeof getDb>, accountId: string): Promise<void> {
  const [profile] = await db
    .select({ profilePictureKey: candidateProfiles.profilePictureKey })
    .from(candidateProfiles)
    .where(eq(candidateProfiles.accountId, accountId))
    .limit(1);

  if (profile?.profilePictureKey) {
    try {
      await deleteProfilePicture(profile.profilePictureKey);
    } catch (error) {
      console.error("Failed to delete existing profile picture:", error);
    }
  }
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

    const [profile] = await db
      .select({ profilePictureKey: candidateProfiles.profilePictureKey })
      .from(candidateProfiles)
      .where(eq(candidateProfiles.accountId, auth.account.id))
      .limit(1);

    if (!profile?.profilePictureKey) {
      return NextResponse.json({
        success: true,
        profilePictureUrl: null,
      });
    }

    const url = await createProfilePictureUrl(profile.profilePictureKey);

    return NextResponse.json({
      success: true,
      profilePictureUrl: url,
    });
  } catch (error) {
    if (error instanceof CentralAuthError) throw error;
    console.error("Profile picture retrieval failed:", error);

    return NextResponse.json(
      { error: "Unable to retrieve profile picture." },
      { status: 500 },
    );
  }
});

export const POST = withCentralAuthErrors(async function POST(request: NextRequest) {
  try {
    const auth = await requireApiUser();

    if (!auth) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 },
      );
    }

    const mediaType = getSafeMediaType(request.headers.get("content-type"));
    if (mediaType !== "multipart/form-data") {
      return rejectUpload(
        "invalid_multipart_content_type",
        "Content-Type must be multipart/form-data",
        { mediaType: mediaType?.slice(0, 100) ?? null },
      );
    }

    const formData = await request.formData();
    const uploadedValue = formData.get(PROFILE_PICTURE_FIELD);

    if (!(uploadedValue instanceof File)) {
      return rejectUpload(
        "missing_or_non_file_profile_picture_field",
        `No file provided. Use field name '${PROFILE_PICTURE_FIELD}'.`,
        {
          expectedFieldPresent: formData.has(PROFILE_PICTURE_FIELD),
          receivedValueType:
            uploadedValue === null ? "missing" : typeof uploadedValue,
        },
      );
    }

    const file = uploadedValue;
    const validation = validateImageFile(file);
    if ("error" in validation) {
      return rejectUpload(validation.reason, validation.error, {
        extensionSupported: validation.reason !== "unsupported_file_extension",
        mimeType: getSafeMediaType(file.type),
        sizeBytes: file.size,
        maxSizeBytes: MAX_FILE_SIZE,
      });
    }

    const { extension } = validation;
    const buffer = Buffer.from(await file.arrayBuffer());
    const objectKey = await generateObjectKey(auth.account.id, extension);

    await deleteExistingPicture(getDb(), auth.account.id);

    await uploadProfilePicture({
      key: objectKey,
      body: buffer,
      contentType: file.type,
    });

    const db = getDb();
    const now = new Date();

    await db
      .update(candidateProfiles)
      .set({
        profilePictureKey: objectKey,
        updatedAt: now,
      })
      .where(eq(candidateProfiles.accountId, auth.account.id));

    const url = await createProfilePictureUrl(objectKey);

    return NextResponse.json({
      success: true,
      profilePictureUrl: url,
    });
  } catch (error) {
    if (error instanceof CentralAuthError) throw error;
    console.error("Profile picture upload failed:", error);

    const safeError = getSafeUploadError(error);
    return NextResponse.json(
      { error: safeError.message || "Unable to upload profile picture." },
      { status: 500 },
    );
  }
});

export const DELETE = withCentralAuthErrors(async function DELETE() {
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
      .select({ profilePictureKey: candidateProfiles.profilePictureKey })
      .from(candidateProfiles)
      .where(eq(candidateProfiles.accountId, auth.account.id))
      .limit(1);

    if (!profile?.profilePictureKey) {
      return NextResponse.json({
        success: true,
        message: "No profile picture to remove.",
      });
    }

    try {
      await deleteProfilePicture(profile.profilePictureKey);
    } catch (error) {
      console.error("Failed to delete profile picture from R2:", error);
    }

    await db
      .update(candidateProfiles)
      .set({
        profilePictureKey: null,
        updatedAt: new Date(),
      })
      .where(eq(candidateProfiles.accountId, auth.account.id));

    return NextResponse.json({
      success: true,
      message: "Profile picture removed.",
    });
  } catch (error) {
    if (error instanceof CentralAuthError) throw error;
    console.error("Profile picture removal failed:", error);

    return NextResponse.json(
      { error: "Unable to remove profile picture." },
      { status: 500 },
    );
  }
});