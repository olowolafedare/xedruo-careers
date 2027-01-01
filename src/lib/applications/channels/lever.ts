import "server-only";

import type { ApplicationForm } from "../form";
import { DeliveryError, readJson, sendRequest, toFormFile, type Packet } from "./types";

/** Lever Postings API: https://github.com/lever/postings-api */
function getApi(region: string | undefined) {
  return `https://api.${region === "eu" ? "eu." : ""}lever.co/v0/postings`;
}

/** Lever's API doesn't show an employer's own questions, and takes one file: the CV. */
export const leverForm: ApplicationForm = {
  resume: "required",
  coverLetter: "optional",
  coverLetterFile: false,
  phoneRequired: false,
  fullNameParts: 1,
  documents: [],
  imagesAllowed: false,
  questions: [],
  consents: [],
};

/** Whether Lever still lists the job. When Lever can't say, the job is treated as open. */
export async function isLeverJobClosed(board: string, postingId: string, region: string | undefined) {
  try {
    const response = await fetch(`${getApi(region)}/${encodeURIComponent(board)}/${encodeURIComponent(postingId)}`, { cache: "no-store", signal: AbortSignal.timeout(10_000) });
    return response.status === 404;
  } catch {
    return false;
  }
}

export async function sendToLever(packet: Packet, key: string) {
  const { board, postingId, region } = packet.target;
  if (!board || !postingId) throw new DeliveryError("The Lever site or job number is missing.", false);
  const { applicant } = packet;
  const body = new FormData();
  body.set("name", applicant.fullName);
  body.set("email", applicant.email);
  if (applicant.phone) body.set("phone", applicant.phone);
  if (applicant.linkedinUrl) body.set("urls[LinkedIn]", applicant.linkedinUrl);
  if (applicant.portfolioUrl) body.set("urls[Portfolio]", applicant.portfolioUrl);
  const comments = [
    packet.coverLetter,
    applicant.location && `Location: ${applicant.location}`,
    ...packet.answers.filter(({ type }) => type !== "file").map(({ question, text }) => `${question}\n${text}`),
  ].filter(Boolean).join("\n\n");
  if (comments) body.set("comments", comments);
  body.set("source", "Hireuo");
  body.set("consent[store]", "true");
  const resume = packet.files.find(({ purpose }) => purpose === "resume");
  if (resume) body.set("resume", await toFormFile(resume));

  const url = `${getApi(region)}/${encodeURIComponent(board)}/${encodeURIComponent(postingId)}?${new URLSearchParams({ key })}`;
  const result = readJson(await sendRequest("Lever", url, { method: "POST", headers: { Accept: "application/json" }, body }));
  if (result?.ok === false) throw new DeliveryError("Lever did not accept the application.", false);
  return typeof result?.applicationId === "string" ? result.applicationId : null;
}
