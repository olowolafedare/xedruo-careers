import type { DocumentPurpose, DocumentRule, RequestedDocument, SubmittedAnswer } from "@/src/lib/db/schema";

/**
 * The application form and its checks. The page and the server share this file, so an
 * applicant sees the same message on the form that the server would give.
 */

export type FormQuestion = {
  key: string;
  label: string;
  type: "short_text" | "long_text" | "single_choice" | "multiple_choice" | "yes_no" | "number" | "url" | "date" | "file";
  required: boolean;
  options: { value: string; label: string }[];
};

export type FormConsent = { key: string; label: string; required: boolean };

export type ApplicationForm = {
  resume: DocumentRule;
  coverLetter: DocumentRule;
  /** Lever takes a cover letter as text only. */
  coverLetterFile: boolean;
  phoneRequired: boolean;
  /** Greenhouse and Lever keep first and last names apart. */
  fullNameParts: 1 | 2;
  documents: RequestedDocument[];
  /** Kinds of file the employer's system accepts for the documents it asks for. */
  imagesAllowed: boolean;
  questions: FormQuestion[];
  consents: FormConsent[];
};

export type UploadedDocument = { id: string; name: string; mimeType: string; sizeBytes: number; type: string };

export type ApplicationInput = {
  fullName: string;
  email: string;
  phone: string;
  location: string;
  linkedinUrl: string;
  portfolioUrl: string;
  coverLetter: string;
  resumeId: string;
  coverLetterId: string;
  /** Requested document id to uploaded file id. */
  documents: Record<string, string>;
  /** Question key to answer. A file question holds the uploaded file's id. */
  answers: Record<string, string[]>;
  consents: string[];
  agreed: boolean;
};

export type CleanApplication = {
  fullName: string;
  email: string;
  phone: string | null;
  location: string | null;
  linkedinUrl: string | null;
  portfolioUrl: string | null;
  coverLetter: string | null;
  answers: SubmittedAnswer[];
  consents: string[];
  documents: { documentId: string; purpose: DocumentPurpose; label: string; questionKey: string | null }[];
};

export const WORD_TYPES = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
];
export const IMAGE_TYPES = ["image/jpeg", "image/png"];
export const MAX_COVER_LETTER = 10_000;
const MAX_ANSWER = 5_000;
const EMAIL = /^[^\s@<>"(),;:\\[\]]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/i;

function webAddress(value: string) {
  const text = value.trim();
  if (!text) return "";
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`);
    return (url.protocol === "https:" || url.protocol === "http:") && url.hostname.includes(".") ? url.toString() : null;
  } catch {
    return null;
  }
}

function checkAnswer(question: FormQuestion, values: string[]): { error: string } | { values: string[]; text: string } {
  const [first = ""] = values;
  switch (question.type) {
    case "single_choice":
    case "multiple_choice": {
      const chosen = question.options.filter(({ value }) => values.includes(value));
      if (chosen.length !== new Set(values).size || (question.type === "single_choice" && chosen.length !== 1)) return { error: "Choose from the list." };
      return { values: chosen.map(({ value }) => value), text: chosen.map(({ label }) => label).join("; ") };
    }
    case "yes_no":
      return first === "yes" || first === "no" ? { values: [first], text: first === "yes" ? "Yes" : "No" } : { error: "Choose yes or no." };
    case "number":
      return /^-?\d{1,15}(\.\d{1,6})?$/.test(first) ? { values: [first], text: first } : { error: "Enter a number." };
    case "date": {
      const date = new Date(`${first}T00:00:00Z`);
      return /^\d{4}-\d{2}-\d{2}$/.test(first) && !Number.isNaN(date.getTime()) && date.toISOString().startsWith(first) ? { values: [first], text: first } : { error: "Enter a date." };
    }
    case "url": {
      const url = webAddress(first);
      return url ? { values: [url], text: url } : { error: "Enter a web address, such as https://example.com." };
    }
    default: {
      const max = question.type === "short_text" ? 500 : MAX_ANSWER;
      return first.length <= max ? { values: [first], text: first } : { error: `Keep this under ${max.toLocaleString("en")} characters.` };
    }
  }
}

/** Errors are keyed by field: fullName, email, resume, coverLetter, doc:<id>, q:<key>, consent:<key>, agreed. */
export function checkApplication(
  form: ApplicationForm,
  input: ApplicationInput,
  files: Map<string, UploadedDocument>,
): { errors: Record<string, string>; application: CleanApplication | null } {
  const errors: Record<string, string> = {};
  const documents: CleanApplication["documents"] = [];
  const text = (value: string) => value.trim();

  const fullName = text(input.fullName).replace(/\s+/g, " ");
  if (!fullName) errors.fullName = "Enter your name.";
  else if (fullName.length > 200 || /https?:|www\./i.test(fullName)) errors.fullName = "Enter only your name.";
  else if (form.fullNameParts === 2 && !fullName.includes(" ")) errors.fullName = "Enter your first and last name. This employer's system needs both.";

  const email = text(input.email);
  if (!email) errors.email = "Enter your email address.";
  else if (email.length > 254 || !EMAIL.test(email)) errors.email = "Check your email address.";

  const phone = text(input.phone);
  if (!phone && form.phoneRequired) errors.phone = "Enter your phone number.";
  else if (phone && (!/^[+\d][\d\s().-]{5,28}(?:\s*(?:x|ext\.?)\s*\d{1,6})?$/i.test(phone) || phone.replace(/\D/g, "").length < 7)) errors.phone = "Check your phone number.";

  const location = text(input.location);
  if (location.length > 200) errors.location = "Keep this under 200 characters.";

  const linkedinUrl = webAddress(input.linkedinUrl);
  if (linkedinUrl === null) errors.linkedinUrl = "Enter a web address, such as https://linkedin.com/in/you.";
  const portfolioUrl = webAddress(input.portfolioUrl);
  if (portfolioUrl === null) errors.portfolioUrl = "Enter a web address, such as https://example.com.";

  function addFile(field: string, id: string, purpose: DocumentPurpose, label: string, questionKey: string | null, allowed: string[]) {
    const file = files.get(id);
    if (!file) errors[field] = "This file is no longer available. Upload it again.";
    else if (!allowed.includes(file.mimeType)) errors[field] = allowed.includes("image/png") ? "Use a PDF, Word, JPG or PNG file." : "Use a PDF or Word file.";
    else documents.push({ documentId: id, purpose, label, questionKey });
  }

  if (form.resume !== "off") {
    if (input.resumeId) addFile("resume", input.resumeId, "resume", "CV", null, WORD_TYPES);
    else if (form.resume === "required") errors.resume = "Add your CV.";
  }

  const coverLetter = form.coverLetter === "off" ? "" : text(input.coverLetter);
  const coverLetterId = form.coverLetter !== "off" && form.coverLetterFile ? input.coverLetterId : "";
  if (coverLetter.length > MAX_COVER_LETTER) errors.coverLetter = `Keep your cover letter under ${MAX_COVER_LETTER.toLocaleString("en")} characters.`;
  else if (coverLetterId) addFile("coverLetter", coverLetterId, "cover_letter", "Cover letter", null, WORD_TYPES);
  else if (!coverLetter && form.coverLetter === "required") errors.coverLetter = form.coverLetterFile ? "Write or upload a cover letter." : "Write a cover letter.";

  const otherTypes = form.imagesAllowed ? [...WORD_TYPES, ...IMAGE_TYPES] : WORD_TYPES;
  for (const wanted of form.documents) {
    const id = input.documents[wanted.id];
    if (id) addFile(`doc:${wanted.id}`, id, "requested", wanted.label, wanted.id, otherTypes);
    else if (wanted.required) errors[`doc:${wanted.id}`] = `Add your ${wanted.label}.`;
  }

  const answers: SubmittedAnswer[] = [];
  for (const question of form.questions) {
    const field = `q:${question.key}`;
    const values = (input.answers[question.key] ?? []).map(text).filter(Boolean);
    if (!values.length) {
      if (question.required) errors[field] = question.type === "file" ? "Add this file." : "Answer this question.";
      continue;
    }
    if (question.type === "file") {
      addFile(field, values[0], "answer", question.label, question.key, otherTypes);
      if (!errors[field]) answers.push({ key: question.key, question: question.label, type: question.type, values: [values[0]], text: files.get(values[0])!.name });
      continue;
    }
    const checked = checkAnswer(question, values);
    if ("error" in checked) errors[field] = checked.error;
    else answers.push({ key: question.key, question: question.label, type: question.type, ...checked });
  }

  const consents = form.consents.filter(({ key }) => input.consents.includes(key)).map(({ key }) => key);
  for (const { key, required } of form.consents) {
    if (required && !consents.includes(key)) errors[`consent:${key}`] = "This employer can't take your application without this.";
  }
  if (!input.agreed) errors.agreed = "Agree to send your details to the employer.";

  if (Object.keys(errors).length) return { errors, application: null };
  return {
    errors,
    application: {
      fullName, email, phone: phone || null, location: location || null,
      linkedinUrl: linkedinUrl || null, portfolioUrl: portfolioUrl || null,
      coverLetter: coverLetter || null, answers, consents, documents,
    },
  };
}
