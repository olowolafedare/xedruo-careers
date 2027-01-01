import type { DeliveryTarget, DocumentPurpose, SubmittedAnswer } from "@/src/lib/db/schema";

/** One application, ready to be sent to an employer. */
export type Packet = {
  applicationId: string;
  reference: string;
  submittedAt: Date;
  job: { id: string; title: string; employer: string; url: string };
  applicant: {
    fullName: string;
    email: string;
    phone: string | null;
    location: string | null;
    linkedinUrl: string | null;
    portfolioUrl: string | null;
  };
  coverLetter: string | null;
  answers: SubmittedAnswer[];
  consents: string[];
  files: PacketFile[];
  target: DeliveryTarget;
};

export type PacketFile = {
  purpose: DocumentPurpose;
  label: string;
  questionKey: string | null;
  name: string;
  mimeType: string;
  read: () => Promise<Buffer>;
  /** A download address that works for one day. */
  link: () => Promise<string>;
};

export class DeliveryError extends Error {
  constructor(
    message: string,
    /** False when sending the same thing again can't work, such as a refused key. */
    readonly mayRetry: boolean,
  ) {
    super(message);
    this.name = "DeliveryError";
  }
}

const TIMEOUT_MS = 25_000;

/** Sends a request and turns every kind of failure into a DeliveryError that says whether to try again. */
export async function sendRequest(system: string, url: string, init: RequestInit) {
  let response: Response;
  try {
    // A redirect is refused, so an applicant's files never end up at another address.
    response = await fetch(url, { ...init, redirect: "manual", cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch {
    throw new DeliveryError(`${system} could not be reached.`, true);
  }
  const text = (await response.text().catch(() => "")).slice(0, 5_000);
  if (response.ok) return text;
  if (response.type === "opaqueredirect" || (response.status >= 300 && response.status < 400)) throw new DeliveryError(`${system} sent a redirect, which is not followed.`, false);
  if (response.status === 401 || response.status === 403) throw new DeliveryError(`${system} refused the key. Connect it again with a working key.`, false);
  if (response.status === 404 || response.status === 410) throw new DeliveryError(`${system} no longer has this job.`, false);
  const mayRetry = response.status === 408 || response.status === 425 || response.status === 429 || response.status >= 500;
  throw new DeliveryError(`${system} answered with status ${response.status}${describe(text)}.`, mayRetry);
}

/** The reason the system gave, kept short. Applicant details are taken out, since staff and employers see this. */
function describe(text: string) {
  const plain = text.replace(/<[^>]+>/g, " ").replace(/[^\s@"']+@[^\s@"']+/g, "[email]").replace(/\+?\d[\d\s().-]{7,}\d/g, "[number]").replace(/\s+/g, " ").trim();
  return plain ? `: ${plain.slice(0, 200)}` : "";
}

export function readJson(text: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(text);
    return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export async function toFormFile(file: PacketFile) {
  return new File([new Uint8Array(await file.read())], file.name, { type: file.mimeType });
}
