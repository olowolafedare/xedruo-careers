import "server-only";

import { EmailError, sendEmail } from "@/src/lib/email/send";
import { DeliveryError, type Packet } from "./types";

/** For employers who take applications by email. Replies go straight to the applicant. */
export async function sendToEmployerEmail(packet: Packet) {
  const { applicant, job } = packet;
  if (!packet.target.email) throw new DeliveryError("The employer's email address is missing.", false);
  const details = [
    ["Name", applicant.fullName], ["Email", applicant.email], ["Phone", applicant.phone], ["Location", applicant.location],
    ["LinkedIn", applicant.linkedinUrl], ["Portfolio", applicant.portfolioUrl],
  ].filter(([, value]) => value).map(([label, value]) => `${label}: ${value}`).join("\n");
  const answers = packet.answers.filter(({ type }) => type !== "file").map(({ question, text }) => `${question}\n${text}`).join("\n\n");
  const text = [
    `${applicant.fullName} applied for ${job.title} at ${job.employer} through Hireuo.`,
    details,
    packet.coverLetter && `Cover letter\n\n${packet.coverLetter}`,
    answers && `Answers\n\n${answers}`,
    packet.files.length ? `Attached: ${packet.files.map(({ label, name }) => `${label} (${name})`).join(", ")}` : null,
    `Reply to this email to write to the applicant.\n\nReference: ${packet.reference}\nJob: ${job.url}`,
  ].filter(Boolean).join("\n\n");
  try {
    return await sendEmail({
      to: packet.target.email,
      subject: `Application for ${job.title}: ${applicant.fullName}`,
      text,
      replyTo: applicant.email,
      attachments: await Promise.all(packet.files.map(async (file) => ({ filename: file.name, content: await file.read() }))),
      idempotencyKey: `application-${packet.applicationId}`,
    });
  } catch (error) {
    if (error instanceof EmailError) throw new DeliveryError(error.message, error.mayRetry);
    throw error;
  }
}
