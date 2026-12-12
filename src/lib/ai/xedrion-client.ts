import "server-only";

export class AiUnavailableError extends Error {
  readonly code: "not_configured" | "unreachable" | "bad_response";

  constructor(
    code: "not_configured" | "unreachable" | "bad_response",
    message: string,
  ) {
    super(message);
    this.name = "AiUnavailableError";
    this.code = code;
  }
}

export type AiConversationTurn = {
  role: "user" | "assistant";
  content: string;
};

function getApiKey() {
  return (
    process.env.XEDRION_COMPANY_API_KEY?.trim() ||
    process.env.XEDRION_AI_API_KEY?.trim() ||
    ""
  );
}

function getBaseUrl() {
  const raw =
    process.env.XEDRION_AI_API_URL?.trim() ||
    "https://xedrion-ai.xedruo.com";
  let base = raw;
  while (base.endsWith("/")) base = base.slice(0, -1);
  return base;
}

function getTimeoutMs() {
  const parsed = Number.parseInt(
    process.env.XEDRION_AI_TIMEOUT_MS?.trim() || "",
    10,
  );
  if (Number.isFinite(parsed) && parsed >= 2000 && parsed <= 120000) {
    return parsed;
  }
  return 35000;
}

export function isAiConfigured() {
  return Boolean(getApiKey());
}

export async function askXedrion(input: {
  query: string;
  conversation?: AiConversationTurn[];
  responseMode?: "normal" | "code";
}): Promise<string> {
  const apiKey = getApiKey();
  if (!apiKey) {
    throw new AiUnavailableError(
      "not_configured",
      "Xedrion AI is not connected yet. Configure XEDRION_COMPANY_API_KEY in the HIREUO server environment.",
    );
  }

  let response: Response;
  try {
    response = await fetch(`${getBaseUrl()}/api/company-assistant`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${apiKey}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        query: input.query.slice(0, 17000),
        conversation: (input.conversation ?? []).slice(-12).map((turn) => ({
          role: turn.role,
          content: turn.content.slice(0, 2500),
        })),
        responseMode: input.responseMode === "code" ? "code" : "normal",
      }),
      signal: AbortSignal.timeout(getTimeoutMs()),
      cache: "no-store",
    });
  } catch {
    throw new AiUnavailableError(
      "unreachable",
      "Could not reach Xedrion AI. Please try again or continue manually.",
    );
  }

  const result = (await response.json().catch(() => null)) as
    | { answer?: unknown; error?: unknown }
    | null;

  if (!response.ok) {
    throw new AiUnavailableError(
      "bad_response",
      typeof result?.error === "string" && result.error.trim()
        ? result.error.trim().slice(0, 300)
        : "Xedrion AI could not complete this request. Please try again.",
    );
  }

  const answer =
    typeof result?.answer === "string" ? result.answer.trim() : "";
  if (!answer) {
    throw new AiUnavailableError(
      "bad_response",
      "Xedrion AI returned an empty response. Please try again.",
    );
  }

  return answer;
}
