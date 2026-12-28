import "server-only";

import type { HeadcountJob } from "./normalizer";

const REQUEST_TIMEOUT_MS = 95_000;
const MAX_WAIT_SECONDS = 30;

export class HeadcountError extends Error {
  constructor(
    readonly code: string,
    readonly status: number | null,
    message: string,
  ) {
    super(message);
    this.name = "HeadcountError";
  }

  /** Asking again in this run can't help: the key is refused or the free records are used up. */
  get stopsRun() {
    return this.status === 401 || this.status === 402 || this.status === 403
      || this.code === "data_limit_exceeded" || this.code === "not_configured";
  }
}

export type HeadcountPage<T> = { data: T[]; next_cursor: string | null };

export function isHeadcountConfigured() {
  return Boolean(process.env.HEADCOUNTLABS_API_KEY?.trim());
}

async function request<T>(params: Record<string, string>, mayRetry: boolean): Promise<HeadcountPage<T>> {
  const key = process.env.HEADCOUNTLABS_API_KEY?.trim();
  if (!key) throw new HeadcountError("not_configured", null, "HEADCOUNTLABS_API_KEY is not set.");
  const base = process.env.HEADCOUNTLABS_API_URL?.trim() || "https://api.headcountlabs.com";

  let response: Response;
  try {
    response = await fetch(`${base}/v1/jobs?${new URLSearchParams(params)}`, {
      headers: { Authorization: `Bearer ${key}`, Accept: "application/json" },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      cache: "no-store",
    });
  } catch {
    throw new HeadcountError("unreachable", null, "Headcount Labs could not be reached.");
  }

  const body = await response.json().catch(() => null) as
    | (HeadcountPage<T> & { error?: { code?: string; message?: string } })
    | null;
  if (response.ok && Array.isArray(body?.data)) return { data: body.data, next_cursor: body.next_cursor ?? null };

  const error = new HeadcountError(
    body?.error?.code ?? "bad_response",
    response.status,
    body?.error?.message?.slice(0, 300) ?? `Headcount Labs answered with status ${response.status}.`,
  );
  const wait = Number(response.headers.get("retry-after"));
  if (mayRetry && !error.stopsRun && [429, 503, 504].includes(response.status) && wait <= MAX_WAIT_SECONDS) {
    await new Promise((resolve) => setTimeout(resolve, Math.max(wait, 1) * 1000));
    return request(params, false);
  }
  throw error;
}

export function listHeadcountJobs(params: Record<string, string>) {
  return request<HeadcountJob>(params, true);
}

/** Only the ids, for jobs that have closed. */
export function listHeadcountJobIds(params: Record<string, string>) {
  return request<{ job_id: string }>({ ...params, fields: "job_id" }, true);
}
