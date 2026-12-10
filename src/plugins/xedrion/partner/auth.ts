import "server-only";

import { createHash, timingSafeEqual } from "node:crypto";

/**
 * Authentication for the Xedrion partner API (Xedrion AI -> Careers).
 *
 * This is the reverse direction of the rest of src/plugins/xedrion, which lets
 * Careers call Xedrion. It uses its own secret, HIREUO_PARTNER_API_KEY, which
 * must match HIREUO_PARTNER_API_KEY on the Xedrion AI Worker. Do not reuse
 * XEDRION_COMPANY_API_KEY: one secret per direction.
 *
 * Trust model: only the Xedrion AI server holds the key. It sends the signed-in
 * user's Xedruo central identity id in X-Xedruo-Identity, which matches
 * hireuo_accounts.xedruo_identity_id. Xedrion only sends it for users who have
 * added the Xedruo Careers plugin and signed in through Xedruo central auth.
 */

export type PartnerAuthResult =
  | { ok: true; identityId: string | null }
  | { ok: false; status: number; error: string };

function digest(value: string): Buffer {
  return createHash("sha256").update(value, "utf8").digest();
}

export function verifyPartnerRequest(request: Request): PartnerAuthResult {
  const expected = process.env.HIREUO_PARTNER_API_KEY?.trim();
  if (!expected) {
    console.error("HIREUO_PARTNER_API_KEY is not configured; the Xedrion partner API is off.");
    return { ok: false, status: 503, error: "This service is temporarily unavailable." };
  }

  const supplied = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  // Compare fixed-length digests so the check takes the same time whatever was sent.
  if (!supplied || !timingSafeEqual(digest(supplied), digest(expected))) {
    return { ok: false, status: 401, error: "Unauthorized." };
  }

  const identity = request.headers.get("x-xedruo-identity")?.trim() ?? "";
  if (identity && (identity.length > 200 || /[\s\u0000-\u001f]/.test(identity))) {
    return { ok: false, status: 400, error: "Invalid identity." };
  }

  return { ok: true, identityId: identity || null };
}

export function partnerJson(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}
