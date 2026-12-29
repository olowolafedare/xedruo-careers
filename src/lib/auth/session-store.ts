import "server-only";

import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { and, eq, gt, isNull } from "drizzle-orm";

import { getDb } from "../db";
import { accounts, sessions } from "../db/schema";
import { getActiveHold } from "../admin/holds";
import { deriveSessionCookieToken, encryptToken, decryptToken } from "./token-crypto";

const COOKIE_NAME = "hireuo_session";

function hashSessionToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

function cookieOptions(expiresAt: Date) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    expires: expiresAt,
  };
}

export type SessionAuthMode = "central_auth" | "local_application_google";

export async function createSession(input: {
  accountId: string;
  authMode?: SessionAuthMode;
  accessToken?: string;
  refreshToken?: string;
  accessTokenExpiresAt?: Date;
  expiresAt: Date;
  userAgent?: string | null;
  ipAddress?: string | null;
  idempotencyKey?: string;
}) {
  if (input.expiresAt <= new Date()) {
    throw new Error("Cannot create an already expired session");
  }

  const authMode = input.authMode ?? "central_auth";
  if (
    authMode === "central_auth" &&
    (!input.accessToken || !input.refreshToken || !input.accessTokenExpiresAt)
  ) {
    throw new Error("Central Auth sessions require access and refresh tokens.");
  }

  const rawToken = input.idempotencyKey
    ? deriveSessionCookieToken(input.idempotencyKey)
    : randomBytes(32).toString("base64url");
  const tokenHash = hashSessionToken(rawToken);
  const db = getDb();

  const [inserted] = await db
    .insert(sessions)
    .values({
      accountId: input.accountId,
      authMode,
      sessionTokenHash: tokenHash,
      accessTokenEncrypted: authMode === "central_auth"
        ? encryptToken(input.accessToken as string)
        : null,
      refreshTokenEncrypted: authMode === "central_auth"
        ? encryptToken(input.refreshToken as string)
        : null,
      accessTokenExpiresAt: authMode === "central_auth"
        ? input.accessTokenExpiresAt
        : null,
      expiresAt: input.expiresAt,
      userAgent: input.userAgent ?? null,
      ipAddress: input.ipAddress ?? null,
    })
    .onConflictDoNothing({ target: sessions.sessionTokenHash })
    .returning({ id: sessions.id });

  let sessionExpiresAt = input.expiresAt;
  if (!inserted) {
    const [existing] = input.idempotencyKey
      ? await db
          .select({
            id: sessions.id,
            accountId: sessions.accountId,
            revokedAt: sessions.revokedAt,
            expiresAt: sessions.expiresAt,
          })
          .from(sessions)
          .where(eq(sessions.sessionTokenHash, tokenHash))
          .limit(1)
      : [];

    if (
      !existing ||
      existing.accountId !== input.accountId ||
      existing.revokedAt ||
      existing.expiresAt <= new Date()
    ) {
      throw new Error("Unable to create an idempotent HIREUO session.");
    }
    sessionExpiresAt = existing.expiresAt;
  }

  try {
    const cookieStore = await cookies();

    cookieStore.set(
      COOKIE_NAME,
      rawToken,
      cookieOptions(sessionExpiresAt),
    );
  } catch (error) {
    if (inserted) {
      await db
        .update(sessions)
        .set({ revokedAt: new Date(), updatedAt: new Date() })
        .where(eq(sessions.id, inserted.id));
    }
    throw error;
  }
}

export async function getCurrentSession() {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(COOKIE_NAME)?.value;

  if (!rawToken) return null;

  const tokenHash = hashSessionToken(rawToken);
  const db = getDb();
  const now = new Date();

  const [result] = await db
    .select({
      session: sessions,
      account: accounts,
    })
    .from(sessions)
    .innerJoin(accounts, eq(sessions.accountId, accounts.id))
    .where(
      and(
        eq(sessions.sessionTokenHash, tokenHash),
        isNull(sessions.revokedAt),
        gt(sessions.expiresAt, now),
      ),
    )
    .limit(1);

  if (!result) return null;
  // Suspending someone ends their sessions. This also stops one made at the same moment.
  if (await getActiveHold("account", result.account.id)) return null;

  await db
    .update(sessions)
    .set({ lastUsedAt: now })
    .where(eq(sessions.id, result.session.id));

  const authMode = (result.session.authMode ?? "central_auth") as SessionAuthMode;
  return {
    account: result.account,
    session: {
      id: result.session.id,
      authMode,
      accessToken: authMode === "central_auth" && result.session.accessTokenEncrypted
        ? decryptToken(result.session.accessTokenEncrypted)
        : null,
      refreshToken: authMode === "central_auth" && result.session.refreshTokenEncrypted
        ? decryptToken(result.session.refreshTokenEncrypted)
        : null,
      accessTokenExpiresAt: authMode === "central_auth"
        ? result.session.accessTokenExpiresAt
        : null,
      expiresAt: result.session.expiresAt,
    },
  };
}


export async function revokeCurrentSession() {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(COOKIE_NAME)?.value;

  cookieStore.set(COOKIE_NAME, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });

  if (rawToken) {
    const now = new Date();

    await getDb()
      .update(sessions)
      .set({
        revokedAt: now,
        updatedAt: now,
      })
      .where(
        and(
          eq(sessions.sessionTokenHash, hashSessionToken(rawToken)),
          isNull(sessions.revokedAt),
        ),
      );
  }
}



export async function updateSessionTokens(input: {
  sessionId: string;
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}) {
  const now = new Date();

  const [updated] = await getDb()
    .update(sessions)
    .set({
      accessTokenEncrypted: encryptToken(input.accessToken),
      refreshTokenEncrypted: encryptToken(input.refreshToken),
      accessTokenExpiresAt: new Date(
        now.getTime() + input.expiresIn * 1000,
      ),
      updatedAt: now,
    })
    .where(
      and(
        eq(sessions.id, input.sessionId),
        eq(sessions.authMode, "central_auth"),
        isNull(sessions.revokedAt),
        gt(sessions.expiresAt, now),
      ),
    )
    .returning({ id: sessions.id });

  if (!updated) {
    throw new Error("Session expired or revoked during token refresh");
  }
}
