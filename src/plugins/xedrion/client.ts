import "server-only";

import { getXedrionConfig } from "./config";

export type XedrionResponseMode = "normal" | "report" | "code";

export type XedrionConversationTurn = {
  role: "user" | "assistant";
  content: string;
};

export type XedrionRequest = {
  query: string;
  responseMode?: XedrionResponseMode;
  conversation?: XedrionConversationTurn[];
  timeoutMs?: number;
  /** Feature-specific wording for the user-facing error messages. */
  messages?: {
    unreachable?: string;
    failed?: string;
  };
};

export type XedrionResult =
  | { ok: true; answer: string }
  | { ok: false; status: number; error: string };

const DEFAULT_TIMEOUT_MS = 35_000;

/**
 * The single place that talks to Xedrion AI. Every feature goes through here,
 * so the key, timeout and error handling live in one spot.
 */
export async function askXedrion(request: XedrionRequest): Promise<XedrionResult> {
  const config = getXedrionConfig();
  if (!config) {
    return {
      ok: false,
      status: 503,
      error:
        "Xedrion AI is not connected yet Configure XEDRION_COMPANY_API_KEY in the Career app server environment",
    };
  }

  let response: Response;
  try {
    response = await fetch(config.companyAssistantUrl, {
      method: "POST",
      headers: {
        authorization: `Bearer ${config.apiKey}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        query: request.query,
        ...(request.responseMode ? { responseMode: request.responseMode } : {}),
        conversation: request.conversation ?? [],
      }),
      signal: AbortSignal.timeout(request.timeoutMs ?? DEFAULT_TIMEOUT_MS),
      cache: "no-store",
    });
  } catch (error) {
    console.error("Xedrion AI request failed:", error);
    return {
      ok: false,
      status: 502,
      error:
        request.messages?.unreachable ?? "Could not reach Xedrion AI Please try again later",
    };
  }

  const result = (await response.json().catch(() => null)) as
    | { answer?: unknown; error?: unknown }
    | null;

  if (!response.ok) {
    console.error("Xedrion AI returned an error:", response.status);
    return {
      ok: false,
      status: response.status >= 500 ? 502 : response.status,
      error:
        typeof result?.error === "string"
          ? result.error
          : (request.messages?.failed ?? "Xedrion AI could not complete this request."),
    };
  }

  const answer = typeof result?.answer === "string" ? result.answer.trim() : "";
  if (!answer) {
    return {
      ok: false,
      status: 502,
      error: "Xedrion AI returned an empty response Please try again",
    };
  }

  return { ok: true, answer };
}
