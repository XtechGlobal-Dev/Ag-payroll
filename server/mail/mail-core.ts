/**
 * Outgoing email: the rules that need no network (user request 2026-12-09, "email send ka built krna ha", with the
 * settings in `.env`). Pure, so the tests can run it; `mail.ts` beside it does the sending.
 *
 * The settings carry the same names as Accountant Genie's (`server/src/core/mail.ts` there), so the values one uses
 * can be pasted into the other's `.env`:
 *   MAIL_FROM          the sender, required by every way of sending ("Accountant Genie <no-reply@example.com.au>")
 *   SENDGRID_API_KEY   SendGrid over HTTP, used first when set
 *   SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_SECURE   any SMTP server
 *   RESEND_API_KEY     Resend over HTTP
 *   MAIL_PROVIDER      sendgrid | smtp | resend, to name one instead of "first set wins"
 * With no sender, or nothing to send through, nothing is sent ("console"): the message goes to the server log on a
 * developer's machine, and the page says no email went out.
 */

/** sent: a mail server took it. logged: email isn't set up, so nothing was sent. failed: the mail server refused it. */
export type MailOutcome = "sent" | "logged" | "failed";

export interface MailMessage {
  to: string;
  subject: string;
  /** Plain text, always sent. */
  text: string;
  /** The same message as HTML. Every value in it must already be escaped. */
  html?: string;
  /** Where a reply goes, when that isn't the sender (`MAIL_FROM` is usually a no-reply address). */
  replyTo?: string;
}

export type MailChoice =
  | { name: "console"; why: string }
  | { name: "sendgrid"; apiKey: string; from: string }
  | { name: "smtp"; host: string; port: number; secure: boolean; user?: string; pass?: string; from: string }
  | { name: "resend"; apiKey: string; from: string };

/** Which way of sending the settings ask for. `env` is `process.env`. */
export function chooseMail(env: Record<string, string | undefined>): MailChoice {
  const from = env.MAIL_FROM?.trim();
  if (!from) return { name: "console", why: "MAIL_FROM is not set" };

  const provider = env.MAIL_PROVIDER?.trim().toLowerCase() || "";
  if (provider && !["sendgrid", "smtp", "resend"].includes(provider)) return { name: "console", why: `MAIL_PROVIDER "${provider}" is not sendgrid, smtp or resend` };

  const sendgridKey = env.SENDGRID_API_KEY?.trim();
  if (sendgridKey && (provider === "" || provider === "sendgrid")) return { name: "sendgrid", apiKey: sendgridKey, from };
  if (provider === "sendgrid") return { name: "console", why: "MAIL_PROVIDER is sendgrid but SENDGRID_API_KEY is not set" };

  const host = env.SMTP_HOST?.trim();
  if (host && (provider === "" || provider === "smtp")) {
    // 465 is TLS from the first byte; 587 and 25 start in the clear and upgrade (STARTTLS). The port decides
    // unless SMTP_SECURE says otherwise: getting this pair wrong makes the connection hang.
    const typed = Number(env.SMTP_PORT?.trim() || 587);
    const port = Number.isInteger(typed) && typed > 0 && typed < 65536 ? typed : 587;
    const declared = env.SMTP_SECURE?.trim().toLowerCase() ?? "";
    const secure = declared === "" ? port === 465 : declared === "true" || declared === "1";
    const user = env.SMTP_USER?.trim() || undefined;
    const pass = env.SMTP_PASS || undefined;
    return { name: "smtp", host, port, secure, ...(user && pass ? { user, pass } : {}), from };
  }
  if (provider === "smtp") return { name: "console", why: "MAIL_PROVIDER is smtp but SMTP_HOST is not set" };

  const resendKey = env.RESEND_API_KEY?.trim();
  if (resendKey) return { name: "resend", apiKey: resendKey, from };
  return { name: "console", why: provider === "resend" ? "MAIL_PROVIDER is resend but RESEND_API_KEY is not set" : "none of SENDGRID_API_KEY, SMTP_HOST and RESEND_API_KEY is set" };
}

/** `MAIL_FROM` may carry a display name: "Accountant Genie <no-reply@example.com.au>". */
export function parseFrom(from: string): { email: string; name?: string } {
  const match = /^\s*(.*?)\s*<\s*([^>\s]+)\s*>\s*$/.exec(from);
  if (!match) return { email: from.trim() };
  const name = match[1].replace(/^"|"$/g, "").trim();
  return name ? { email: match[2], name } : { email: match[2] };
}

/** "j***@example.com": enough to recognise in a log, not enough to collect. */
export function maskEmail(email: string): string {
  const [local = "", domain = ""] = email.split("@");
  return `${local.slice(0, 1)}***@${domain}`;
}

/** A value on its way into an HTML message. */
export const escapeHtml = (v: string): string => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/** A value on its way into a header (the subject): one line, no control characters. */
export const oneLine = (v: string, max = 150): string =>
  v
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
