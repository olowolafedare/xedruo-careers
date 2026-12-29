import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";

const API = "https://api.paystack.co";

function secretKey() {
  return process.env.PAYSTACK_SECRET_KEY?.trim() || null;
}

export function isPaystackReady() {
  return secretKey() !== null;
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const key = secretKey();
  if (!key) throw new Error("PAYSTACK_SECRET_KEY is not configured.");
  const response = await fetch(API + path, {
    ...init,
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  const payload = (await response.json().catch(() => null)) as { status?: boolean; message?: string; data?: T } | null;
  if (!response.ok || !payload?.status || !payload.data) {
    throw new Error(`Paystack ${path.split("?")[0]} failed with ${response.status}: ${payload?.message ?? "no message"}`);
  }
  return payload.data;
}

export async function startPaystackPayment(input: {
  email: string;
  amount: number;
  currency: string;
  reference: string;
  callbackUrl: string;
}) {
  const data = await call<{ authorization_url: string }>("/transaction/initialize", {
    method: "POST",
    body: JSON.stringify({
      email: input.email,
      amount: input.amount,
      currency: input.currency,
      reference: input.reference,
      callback_url: input.callbackUrl,
    }),
  });
  return data.authorization_url;
}

export async function checkPaystackPayment(reference: string) {
  return call<{ status: string; reference: string; amount: number; currency: string }>(
    `/transaction/verify/${encodeURIComponent(reference)}`,
  );
}

/** The signature is an HMAC SHA-512 of the exact body that was sent. */
export function isPaystackSignature(body: string, signature: string | null, key = secretKey()) {
  if (!key || !signature) return false;
  const expected = Buffer.from(createHmac("sha512", key).update(body).digest("hex"));
  const received = Buffer.from(signature);
  return expected.length === received.length && timingSafeEqual(expected, received);
}
