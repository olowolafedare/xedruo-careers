import "server-only";
import { CV_EXTRACTION_SCHEMA_VERSION } from "./cv-profile-extraction";
import { toPercent } from "./job-matching-pure";

export class AiUnavailableError extends Error {
  readonly code: "not_configured" | "unreachable" | "bad_response";
  readonly diagnostics?: {
    status?: number;
    upstreamCode?: string;
    requestId?: string;
    provider?: string;
    model?: string;
    stage?: string;
    elapsedMs?: number;
    errorName?: string;
    responseJsonParsed?: boolean;
    responseReceived?: boolean;
    responseTruncated?: boolean;
    jsonParsed?: boolean | null;
    schemaValidated?: boolean;
    validationErrors?: string[];
    providerAttempts?: Array<Record<string, unknown>>;
  };

  constructor(
    code: "not_configured" | "unreachable" | "bad_response",
    message: string,
    diagnostics?: AiUnavailableError["diagnostics"],
  ) {
    super(message);
    this.name = "AiUnavailableError";
    this.code = code;
    this.diagnostics = diagnostics;
  }
}

export type AiConversationTurn = {
  role: "user" | "assistant";
  content: string;
};

export type XedrionResult = {
  answer: string;
  provider: string | null;
  model?: string | null;
  requestId: string;
  schemaVersion: string | null;
  cached: boolean;
};

export type JobMatchingScore = {
  overallScore: number;
  confidence: number | null;
  explanation: string | null;
  matchedSkills: string[];
  missingSkills: string[];
  scoreBreakdown: {
    skills: number | null;
    experience: number | null;
    education: number | null;
    location: number | null;
    salary: number | null;
  };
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

function getTimeoutMs(override?: number) {
  if (override !== undefined && Number.isFinite(override)) {
    if (override >= 2000 && override <= 120000) return Math.trunc(override);
  }
  const parsed = Number.parseInt(
    process.env.XEDRION_AI_TIMEOUT_MS?.trim() || "",
    10,
  );
  if (Number.isFinite(parsed) && parsed >= 2000 && parsed <= 120000) {
    return parsed;
  }
  return 35000;
}

function asStringField(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

export async function askXedrionDetailed(input: {
  query: string;
  conversation?: AiConversationTurn[];
  responseMode?: "normal" | "code";
  timeoutMs?: number;
}): Promise<XedrionResult> {
  const apiKey = getApiKey();
  if (!apiKey) {
    throw new AiUnavailableError(
      "not_configured",
      "Xedrion AI is not connected yet. Configure XEDRION_COMPANY_API_KEY in the HIREUO server environment.",
    );
  }

  const requestId = crypto.randomUUID();

  let response: Response;
  try {
    response = await fetch(`${getBaseUrl()}/api/company-assistant`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${apiKey}`,
        "content-type": "application/json",
        "x-request-id": requestId,
      },
      body: JSON.stringify({
        query: input.query.slice(0, 17000),
        conversation: (input.conversation ?? []).slice(-12).map((turn) => ({
          role: turn.role,
          content: turn.content.slice(0, 2500),
        })),
        responseMode: input.responseMode === "code" ? "code" : "normal",
      }),
      signal: AbortSignal.timeout(getTimeoutMs(input.timeoutMs)),
      cache: "no-store",
    });
  } catch {
    throw new AiUnavailableError(
      "unreachable",
      "Could not reach Xedrion AI. Please try again or continue manually.",
    );
  }

  const result = (await response.json().catch(() => null)) as
    | {
        answer?: unknown;
        error?: unknown;
        provider?: unknown;
        modelProvider?: unknown;
        schemaVersion?: unknown;
        cached?: unknown;
        requestId?: unknown;
      }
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

  return {
    answer,
    provider: asStringField(result?.provider) ?? asStringField(result?.modelProvider),
    model: null,
    requestId: asStringField(result?.requestId) ?? requestId,
    schemaVersion: asStringField(result?.schemaVersion),
    cached: result?.cached === true,
  };
}

export async function askXedrion(input: {
  query: string;
  conversation?: AiConversationTurn[];
  responseMode?: "normal" | "code";
  timeoutMs?: number;
}): Promise<string> {
  const result = await askXedrionDetailed(input);
  return result.answer;
}

/**
 * Dedicated structured CV extraction against Xedrion's `cv_extraction` task:
 * strict JSON generation against contract hireuo-cv-extraction/v1, validated
 * inside Xedrion before responding. The raw CV text is sent only to this
 * server-to-server endpoint and is never logged here.
 */
export async function askXedrionExtraction(input: {
  cvText: string;
  documentId?: string;
  requestId?: string;
  timeoutMs?: number;
}): Promise<XedrionResult> {
  const apiKey = getApiKey();
  if (!apiKey) {
    throw new AiUnavailableError(
      "not_configured",
      "Xedrion AI is not connected yet. Configure XEDRION_COMPANY_API_KEY in the HIREUO server environment.",
    );
  }

  const requestId = input.requestId || crypto.randomUUID();
  const documentId = input.documentId && /^[0-9a-f-]{36}$/i.test(input.documentId)
    ? input.documentId
    : undefined;

  let response: Response;
  try {
    response = await fetch(`${getBaseUrl()}/api/company-assistant`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${apiKey}`,
        "content-type": "application/json",
        "x-request-id": requestId,
        ...(documentId ? { "x-document-id": documentId } : {}),
      },
      body: JSON.stringify({
        task: "cv_extraction",
        schemaVersion: CV_EXTRACTION_SCHEMA_VERSION,
        requestId,
        cvText: input.cvText.slice(0, 30000),
      }),
      signal: AbortSignal.timeout(getTimeoutMs(input.timeoutMs)),
      cache: "no-store",
    });
  } catch (error) {
    throw new AiUnavailableError(
      "unreachable",
      "Could not reach Xedrion AI. Please try again or continue manually.",
        {
          requestId,
          stage: "http_request",
          errorName: error instanceof Error ? error.name : "UnknownError",
        },
      );
  }

  const responseBody = await response.json().catch(() => null);
  const result = responseBody as
      | {
        answer?: unknown;
        error?: unknown;
        code?: unknown;
        provider?: unknown;
        model?: unknown;
        schemaVersion?: unknown;
        requestId?: unknown;
        validated?: unknown;
        diagnostics?: unknown;
        errors?: unknown;
        providerAttempts?: unknown;
      }
      | null;
  const upstreamRequestId = asStringField(result?.requestId) ?? requestId;
  const diagnosticsRecord = result?.diagnostics && typeof result.diagnostics === "object"
      ? result.diagnostics as Record<string, unknown>
      : {};
  const validationErrors = Array.isArray(result?.errors)
      ? result.errors.filter((item): item is string => typeof item === "string").slice(0, 20)
      : Array.isArray(diagnosticsRecord.validationErrors)
        ? diagnosticsRecord.validationErrors.filter((item): item is string => typeof item === "string").slice(0, 20)
        : [];
  const providerAttempts = Array.isArray(result?.providerAttempts)
      ? result.providerAttempts.filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object").slice(0, 5)
      : Array.isArray(diagnosticsRecord.attempts)
        ? diagnosticsRecord.attempts.filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object").slice(0, 5)
        : [];

  if (!response.ok) {
      throw new AiUnavailableError(
        "bad_response",
        typeof result?.error === "string" && result.error.trim()
          ? result.error.trim().slice(0, 300)
          : "Xedrion AI could not complete this request. Please try again.",
        {
          status: response.status,
          upstreamCode: asStringField(result?.code) ?? undefined,
          requestId: upstreamRequestId,
          provider: asStringField(result?.provider) ?? undefined,
          model: asStringField(result?.model) ?? undefined,
          stage: asStringField(diagnosticsRecord.stage) ?? undefined,
          elapsedMs: typeof diagnosticsRecord.elapsedMs === "number"
            ? diagnosticsRecord.elapsedMs
            : undefined,
          responseJsonParsed: responseBody !== null,
          responseReceived: true,
          responseTruncated: diagnosticsRecord.responseTruncated === true,
          jsonParsed: typeof diagnosticsRecord.jsonParsed === "boolean"
            ? diagnosticsRecord.jsonParsed
            : null,
          schemaValidated: diagnosticsRecord.schemaValidated === true,
          validationErrors,
          providerAttempts,
        },
      );
  }

  if (responseBody === null || !result) {
      throw new AiUnavailableError(
        "bad_response",
        "Xedrion AI returned an unreadable response. Please retry.",
        {
          status: response.status,
          requestId,
          stage: "response_json_parse",
          responseJsonParsed: false,
          responseReceived: true,
        },
      );
  }

  const answer =
    typeof result?.answer === "string" ? result.answer.trim() : "";
  if (!answer) {
    throw new AiUnavailableError(
      "bad_response",
      "Xedrion AI returned an empty response. Please try again.",
      {
        status: response.status,
        requestId: upstreamRequestId,
        stage: "response_envelope_validation",
        provider: asStringField(result.provider) ?? undefined,
        model: asStringField(result.model) ?? undefined,
        responseJsonParsed: true,
        responseReceived: true,
      },
    );
  }

  const schemaVersion = asStringField(result?.schemaVersion);
  if (schemaVersion !== CV_EXTRACTION_SCHEMA_VERSION || result.validated !== true) {
    throw new AiUnavailableError(
      "bad_response",
      "Xedrion AI returned a CV extraction response that did not pass contract validation.",
      {
        status: response.status,
        requestId: upstreamRequestId,
        provider: asStringField(result.provider) ?? undefined,
        model: asStringField(result.model) ?? undefined,
        stage: "response_contract_validation",
        responseJsonParsed: true,
        responseReceived: true,
        validationErrors: schemaVersion !== CV_EXTRACTION_SCHEMA_VERSION
          ? [`schemaVersion:${schemaVersion ?? "missing"}`]
          : ["validated_flag_missing_or_false"],
      },
    );
  }

  return {
    answer,
    provider: asStringField(result?.provider),
    model: asStringField(result?.model),
    requestId: upstreamRequestId,
    schemaVersion,
    cached: false,
  };
}

/**
 * Dedicated structured job matching against Xedrion's `job_matching` task:
 * strict JSON generation against contract hireuo-job-matching/v1, validated
 * inside Xedrion before responding. Returns the parsed compatibility score.
 */
export async function askXedrionMatching(input: {
  candidateProfile: {
    fullName?: string | null;
    headline?: string | null;
    summary?: string | null;
    yearsExperience?: number | null;
    skills?: Array<{ name: string | null; category: string | null; proficiency: string | null }>;
    workExperience?: Array<{ title: string | null; company: string | null; responsibilities: string | null }>;
    education?: Array<{ degree: string | null; institution: string | null; fieldOfStudy: string | null }>;
    certifications?: Array<{ name: string | null }>;
  };
  job: {
    id: string;
    title: string;
    description: string | null;
    requirements: string | null;
    employmentType: string | null;
    workplaceType: string | null;
    location: string | null;
    salaryMin: number | null;
    salaryMax: number | null;
    salaryCurrency: string | null;
    experienceLevel: string | null;
  };
  requestId?: string;
  jobId?: string;
  timeoutMs?: number;
}): Promise<XedrionResult & { score: JobMatchingScore }> {
  const apiKey = getApiKey();
  if (!apiKey) {
    throw new AiUnavailableError(
      "not_configured",
      "Xedrion AI is not connected yet. Configure XEDRION_COMPANY_API_KEY in the HIREUO server environment.",
    );
  }

  const requestId = input.requestId || crypto.randomUUID();

  let response: Response;
  try {
    response = await fetch(`${getBaseUrl()}/api/company-assistant`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${apiKey}`,
        "content-type": "application/json",
        "x-request-id": requestId,
      },
      body: JSON.stringify({
        task: "job_matching",
        schemaVersion: "hireuo-job-matching/v1",
        requestId,
        jobId: input.jobId,
        candidateProfile: input.candidateProfile,
        job: input.job,
      }),
      signal: AbortSignal.timeout(getTimeoutMs(input.timeoutMs)),
      cache: "no-store",
    });
  } catch (error) {
    throw new AiUnavailableError(
      "unreachable",
      "Could not reach Xedrion AI. Please try again or continue manually.",
      {
        requestId,
        stage: "http_request",
        errorName: error instanceof Error ? error.name : "UnknownError",
      },
    );
  }

  const responseBody = await response.json().catch(() => null);
  const result = responseBody as
    | {
        answer?: unknown;
        error?: unknown;
        code?: unknown;
        provider?: unknown;
        model?: unknown;
        schemaVersion?: unknown;
        requestId?: unknown;
        validated?: unknown;
        diagnostics?: unknown;
        errors?: unknown;
        providerAttempts?: unknown;
      }
    | null;

  const upstreamRequestId = asStringField(result?.requestId) ?? requestId;
  const diagnosticsRecord = result?.diagnostics && typeof result.diagnostics === "object"
    ? result.diagnostics as Record<string, unknown>
    : {};
  const validationErrors = Array.isArray(result?.errors)
    ? result.errors.filter((item): item is string => typeof item === "string").slice(0, 20)
    : Array.isArray(diagnosticsRecord.validationErrors)
      ? diagnosticsRecord.validationErrors.filter((item): item is string => typeof item === "string").slice(0, 20)
      : [];
  const providerAttempts = Array.isArray(result?.providerAttempts)
    ? result.providerAttempts.filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object").slice(0, 5)
    : Array.isArray(diagnosticsRecord.attempts)
      ? diagnosticsRecord.attempts.filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object").slice(0, 5)
      : [];

  if (!response.ok) {
    throw new AiUnavailableError(
      "bad_response",
      typeof result?.error === "string" && result.error.trim()
        ? result.error.trim().slice(0, 300)
        : "Xedrion AI could not complete this request. Please try again.",
      {
        status: response.status,
        upstreamCode: asStringField(result?.code) ?? undefined,
        requestId: upstreamRequestId,
        provider: asStringField(result?.provider) ?? undefined,
        model: asStringField(result?.model) ?? undefined,
        stage: asStringField(diagnosticsRecord.stage) ?? undefined,
        elapsedMs: typeof diagnosticsRecord.elapsedMs === "number"
          ? diagnosticsRecord.elapsedMs
          : undefined,
        responseJsonParsed: responseBody !== null,
        responseReceived: true,
        responseTruncated: diagnosticsRecord.responseTruncated === true,
        jsonParsed: typeof diagnosticsRecord.jsonParsed === "boolean"
          ? diagnosticsRecord.jsonParsed
          : null,
        schemaValidated: diagnosticsRecord.schemaValidated === true,
        validationErrors,
        providerAttempts,
      },
    );
  }

  if (responseBody === null || !result) {
    throw new AiUnavailableError(
      "bad_response",
      "Xedrion AI returned an unreadable response. Please retry.",
      {
        status: response.status,
        requestId,
        stage: "response_json_parse",
        responseJsonParsed: false,
        responseReceived: true,
      },
    );
  }

  const answer =
    typeof result?.answer === "string" ? result.answer.trim() : "";
  if (!answer) {
    throw new AiUnavailableError(
      "bad_response",
      "Xedrion AI returned an empty response. Please try again.",
      {
        status: response.status,
        requestId: upstreamRequestId,
        stage: "response_envelope_validation",
        provider: asStringField(result.provider) ?? undefined,
        model: asStringField(result.model) ?? undefined,
        responseJsonParsed: true,
        responseReceived: true,
      },
    );
  }

  const schemaVersion = asStringField(result?.schemaVersion);
  if (schemaVersion !== "hireuo-job-matching/v1" || result.validated !== true) {
    throw new AiUnavailableError(
      "bad_response",
      "Xedrion AI returned a job matching response that did not pass contract validation.",
      {
        status: response.status,
        requestId: upstreamRequestId,
        provider: asStringField(result.provider) ?? undefined,
        model: asStringField(result.model) ?? undefined,
        stage: "response_contract_validation",
        responseJsonParsed: true,
        responseReceived: true,
        validationErrors: schemaVersion !== "hireuo-job-matching/v1"
          ? [`schemaVersion:${schemaVersion ?? "missing"}`]
          : ["validated_flag_missing_or_false"],
      },
    );
  }

  let score: JobMatchingScore;
  try {
    const parsed = JSON.parse(answer);
    const overallScore = toPercent(parsed.overallScore);
    if (overallScore === null) throw new Error("The overall score is missing.");
    score = {
      overallScore,
      confidence: parsed.confidence === 1 ? 100 : toPercent(parsed.confidence),
      explanation: typeof parsed.explanation === "string" ? parsed.explanation : null,
      matchedSkills: Array.isArray(parsed.matchedSkills)
        ? parsed.matchedSkills.filter((s: unknown) => typeof s === "string").map(String)
        : [],
      missingSkills: Array.isArray(parsed.missingSkills)
        ? parsed.missingSkills.filter((s: unknown) => typeof s === "string").map(String)
        : [],
      scoreBreakdown: {
        skills: typeof parsed.scoreBreakdown?.skills === "number" ? parsed.scoreBreakdown.skills : null,
        experience: typeof parsed.scoreBreakdown?.experience === "number" ? parsed.scoreBreakdown.experience : null,
        education: typeof parsed.scoreBreakdown?.education === "number" ? parsed.scoreBreakdown.education : null,
        location: typeof parsed.scoreBreakdown?.location === "number" ? parsed.scoreBreakdown.location : null,
        salary: typeof parsed.scoreBreakdown?.salary === "number" ? parsed.scoreBreakdown.salary : null,
      },
    };
  } catch {
    throw new AiUnavailableError(
      "bad_response",
      "Xedrion AI returned a job matching response that could not be parsed.",
      {
        status: response.status,
        requestId: upstreamRequestId,
        stage: "score_parse",
        responseJsonParsed: true,
        responseReceived: true,
      },
    );
  }

  return {
    answer,
    provider: asStringField(result?.provider),
    model: asStringField(result?.model),
    requestId: upstreamRequestId,
    schemaVersion,
    cached: false,
    score,
  };
}
