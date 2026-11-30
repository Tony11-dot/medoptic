// How an email leaves the app: the exact message we compose and the transport
// that carries it. Kept apart from notify.ts so tests can build the very same
// message and send it through nodemailer's JSON transport (no SMTP involved).
import "server-only";
import type { Transporter } from "nodemailer";
import type Mail from "nodemailer/lib/mailer";

/** The message handed to nodemailer. No attachments, no raw MIME: the
 * advisories that forced the nodemailer 8 -> 10 upgrade concern those options. */
export function emailMessage(
  senderName: string,
  user: string,
  to: string,
  subject: string,
  text: string,
  html?: string,
): Mail.Options {
  return { from: `${senderName} <${user}>`, to, subject, text, html };
}

let override: Transporter | null = null;

/** Gmail SMTP with an app password, or the test transport when one is set. */
export async function mailTransport(user: string, pass: string): Promise<Transporter> {
  if (override) return override;
  const nodemailer = await import("nodemailer");
  return nodemailer.createTransport({ service: "gmail", auth: { user, pass } });
}

/** Tests only: use this transport instead (pass null to go back). */
export function setMailTransportForTests(transport: Transporter | null): void {
  override = transport;
}
