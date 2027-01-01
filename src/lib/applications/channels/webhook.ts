import "server-only";

import { createHmac } from "node:crypto";

import { DeliveryError, readJson, sendRequest, type Packet } from "./types";

/** Only public https addresses. Anything inside a private network is refused. */
export function getWebhookProblem(value: string) {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return "Enter a full web address that starts with https://.";
  }
  if (url.protocol !== "https:") return "The address must start with https://.";
  if (url.username || url.password) return "Leave the user name and password out of the address.";
  if (url.port) return "Use an address without a port number.";
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  const isIp = /^[\d.]+$/.test(host) || host.startsWith("[");
  if (isIp || !host.includes(".") || /(^|\.)(localhost|local|internal|lan|home|corp|test|invalid|example)$/.test(host)) return "Use a public web address, such as https://hr.yourcompany.com/applications.";
  return null;
}

export function signWebhook(secret: string, timestamp: number, body: string) {
  return createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex");
}

export async function sendToWebhook(packet: Packet, endpointUrl: string, secret: string) {
  const problem = getWebhookProblem(endpointUrl);
  if (problem) throw new DeliveryError(problem, false);
  const body = JSON.stringify({
    event: "application.submitted",
    application_id: packet.applicationId,
    reference: packet.reference,
    submitted_at: packet.submittedAt.toISOString(),
    job: packet.job,
    applicant: {
      full_name: packet.applicant.fullName,
      email: packet.applicant.email,
      phone: packet.applicant.phone,
      location: packet.applicant.location,
      linkedin_url: packet.applicant.linkedinUrl,
      portfolio_url: packet.applicant.portfolioUrl,
    },
    cover_letter: packet.coverLetter,
    answers: packet.answers.map(({ key, question, type, text }) => ({ id: key, question, type, answer: text })),
    // Download links last one day, so the receiving system should copy the files straight away.
    documents: await Promise.all(packet.files.map(async (file) => ({ type: file.purpose, label: file.label, name: file.name, mime_type: file.mimeType, url: await file.link() }))),
  });
  const timestamp = Math.floor(Date.now() / 1000);
  const text = await sendRequest("The employer's system", endpointUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "User-Agent": "Hireuo-Applications/1.0",
      "Idempotency-Key": packet.applicationId,
      "X-Hireuo-Timestamp": String(timestamp),
      "X-Hireuo-Signature": `sha256=${signWebhook(secret, timestamp, body)}`,
    },
    body,
  });
  const id = readJson(text)?.id;
  return typeof id === "string" || typeof id === "number" ? String(id).slice(0, 200) : null;
}
