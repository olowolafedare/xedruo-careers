import "server-only";

import type { ApplicationForm, FormConsent, FormQuestion } from "../form";
import { DeliveryError, readJson, sendRequest, toFormFile, type Packet } from "./types";

/** Greenhouse Job Board API: https://docs.greenhouse.io/job-board.html */
const API = "https://boards-api.greenhouse.io/v1/boards";

type Field = { name?: string; type?: string; values?: { value: number | string; label: string }[] };
type Question = { required?: boolean | null; label?: string; fields?: Field[] };
export type GreenhouseJob = {
  questions?: Question[];
  demographic_questions?: { questions?: { required?: boolean }[] } | null;
  data_compliance?: { type?: string; requires_consent?: boolean; requires_processing_consent?: boolean; requires_retention_consent?: boolean; retention_period?: number | null }[] | null;
};

export type GreenhouseForm =
  | { state: "ready"; form: ApplicationForm }
  | { state: "closed" }
  /** The employer asks for something this form can't send, so applying here would lose it. */
  | { state: "unsupported" }
  | { state: "unreachable" };

const types: Record<string, FormQuestion["type"]> = {
  input_text: "short_text",
  textarea: "long_text",
  multi_value_single_select: "single_choice",
  multi_value_multi_select: "multiple_choice",
  input_file: "file",
};

/** Turns the employer's own Greenhouse questions into ours. */
export function mapGreenhouseJob(job: GreenhouseJob): ApplicationForm | null {
  // Voluntary questions about background are left out. When one must be answered, the form can't be complete.
  if (job.demographic_questions?.questions?.some(({ required }) => required)) return null;

  const questions: FormQuestion[] = [];
  const rules = { resume: "off", coverLetter: "off" } as Pick<ApplicationForm, "resume" | "coverLetter">;
  let phoneRequired = false;
  for (const question of job.questions ?? []) {
    const required = Boolean(question.required);
    const fields = (question.fields ?? []).filter(({ type }) => type !== "input_hidden");
    const names = fields.map(({ name }) => name ?? "");
    if (names.includes("resume")) rules.resume = required ? "required" : "optional";
    else if (names.includes("cover_letter")) rules.coverLetter = required ? "required" : "optional";
    else if (names.includes("phone")) phoneRequired = required;
    else if (names.some((name) => ["first_name", "last_name", "email"].includes(name))) continue;
    else {
      // Some questions offer a file or text for the same answer. The first kind is used.
      const field = fields.find(({ name, type }) => /^question_\d+(\[\])?$/.test(name ?? "") && type && types[type]);
      if (!field) {
        if (required) return null;
        continue;
      }
      questions.push({
        key: field.name!.replace("[]", ""),
        label: question.label?.trim() || "Question",
        type: types[field.type!],
        required,
        options: (field.values ?? []).map(({ value, label }) => ({ value: String(value), label })),
      });
    }
  }

  const consents: FormConsent[] = [];
  const compliance = job.data_compliance?.find(({ type }) => type === "gdpr");
  if (compliance?.requires_processing_consent) consents.push({ key: "gdpr_processing_consent_given", label: "I agree that the employer may process my personal data to consider my application.", required: true });
  else if (compliance?.requires_consent) consents.push({ key: "gdpr_consent_given", label: "I agree that the employer may process and keep my personal data to consider my application.", required: true });
  if (compliance?.requires_retention_consent) {
    const period = compliance.retention_period ? ` for ${compliance.retention_period} days` : "";
    consents.push({ key: "gdpr_retention_consent_given", label: `I agree that the employer may keep my personal data${period} to consider me for other jobs.`, required: false });
  }

  return { ...rules, coverLetterFile: true, phoneRequired, fullNameParts: 2, documents: [], imagesAllowed: false, questions, consents };
}

export async function loadGreenhouseForm(board: string, postingId: string): Promise<GreenhouseForm> {
  let response: Response;
  try {
    response = await fetch(`${API}/${encodeURIComponent(board)}/jobs/${encodeURIComponent(postingId)}?questions=true`, {
      headers: { Accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(10_000),
    });
  } catch {
    return { state: "unreachable" };
  }
  if (response.status === 404 || response.status === 410) return { state: "closed" };
  const job = response.ok ? ((await response.json().catch(() => null)) as GreenhouseJob | null) : null;
  // Without the questions the form would look complete when it isn't.
  if (!Array.isArray(job?.questions)) return { state: "unreachable" };
  const form = mapGreenhouseJob(job);
  return form ? { state: "ready", form } : { state: "unsupported" };
}

export async function sendToGreenhouse(packet: Packet, key: string) {
  const { board, postingId } = packet.target;
  if (!board || !postingId) throw new DeliveryError("The Greenhouse board or job number is missing.", false);
  const { applicant } = packet;
  const [firstName, ...lastNames] = applicant.fullName.split(" ");
  const body = new FormData();
  body.set("first_name", firstName);
  body.set("last_name", lastNames.join(" ") || "-");
  body.set("email", applicant.email);
  if (applicant.phone) body.set("phone", applicant.phone);
  const files = new Map(packet.files.map((file) => [file.questionKey ?? file.purpose, file]));
  const resume = files.get("resume");
  if (resume) body.set("resume", await toFormFile(resume));
  const coverLetter = files.get("cover_letter");
  if (coverLetter) body.set("cover_letter", await toFormFile(coverLetter));
  else if (packet.coverLetter) body.set("cover_letter_text", packet.coverLetter);
  for (const answer of packet.answers) {
    // Only questions that came from Greenhouse have a place there.
    if (!/^question_\d+$/.test(answer.key)) continue;
    const file = answer.type === "file" ? files.get(answer.key) : undefined;
    if (file) body.set(answer.key, await toFormFile(file));
    else if (answer.type === "multiple_choice") answer.values.forEach((value) => body.append(`${answer.key}[]`, value));
    else body.set(answer.key, answer.values[0] ?? "");
  }
  for (const consent of packet.consents) body.set(`data_compliance[${consent}]`, "true");

  const text = await sendRequest("Greenhouse", `${API}/${encodeURIComponent(board)}/jobs/${encodeURIComponent(postingId)}`, {
    method: "POST",
    headers: { Authorization: `Basic ${Buffer.from(`${key}:`).toString("base64")}`, Accept: "application/json" },
    body,
  });
  const result = readJson(text);
  return typeof result?.id === "number" || typeof result?.id === "string" ? String(result.id) : null;
}
