import "server-only";

/** Sends email through Resend (https://resend.com). Nothing is sent until both settings are filled in. */
export type Email = {
  to: string;
  subject: string;
  text: string;
  replyTo?: string;
  attachments?: { filename: string; content: Buffer }[];
  /** Sending again with the same key within a day does not send a second email. */
  idempotencyKey: string;
};

export class EmailError extends Error {
  constructor(message: string, readonly mayRetry: boolean) {
    super(message);
    this.name = "EmailError";
  }
}

export function isEmailReady() {
  return Boolean(process.env.RESEND_API_KEY?.trim() && process.env.EMAIL_FROM?.trim());
}

export async function sendEmail(email: Email) {
  const key = process.env.RESEND_API_KEY?.trim();
  const from = process.env.EMAIL_FROM?.trim();
  if (!key || !from) throw new EmailError("Email is not set up. Add RESEND_API_KEY and EMAIL_FROM.", true);

  let response: Response;
  try {
    response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "Idempotency-Key": email.idempotencyKey },
      body: JSON.stringify({
        from,
        to: [email.to],
        subject: email.subject.replace(/[\r\n]+/g, " ").slice(0, 200),
        text: email.text,
        html: toHtml(email.text),
        ...(email.replyTo ? { reply_to: email.replyTo } : {}),
        ...(email.attachments?.length ? { attachments: email.attachments.map(({ filename, content }) => ({ filename, content: content.toString("base64") })) } : {}),
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(25_000),
    });
  } catch {
    throw new EmailError("The email service could not be reached.", true);
  }
  const body = (await response.json().catch(() => null)) as { id?: string } | null;
  if (!response.ok) throw new EmailError(`The email service answered with status ${response.status}.`, response.status === 401 || response.status === 403 || response.status === 429 || response.status >= 500);
  return body?.id ?? null;
}

/** The same words as the plain text, with working links. */
function toHtml(text: string) {
  const escaped = text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const linked = escaped.replace(/https?:\/\/[^\s<]+[^\s<.,)]/g, (url) => `<a href="${url}" style="color:#1746D1">${url}</a>`);
  return `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.6;color:#0B1B3D;max-width:600px">${linked.replace(/\n/g, "<br>")}</div>`;
}
