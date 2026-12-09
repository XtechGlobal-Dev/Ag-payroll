import "server-only";
import { chooseMail, maskEmail, parseFrom, type MailChoice, type MailMessage, type MailOutcome } from "./mail-core";

/**
 * Outgoing email (2026-12-09). One way out: `deliver`, which never throws and says what happened, so the caller
 * can carry on (an invite is already saved when its email is tried) and tell the person the truth. Which service
 * sends is decided by `.env` alone (`mail-core.ts`); nothing that sends mail knows which one ran.
 *
 * Every link Payroll emails lets its reader in somewhere, so a message body is written to the log only on a
 * developer's machine, never in production.
 */

/** A mail server gets this long to answer before the send counts as refused. */
const TIMEOUT_MS = 15_000;

type Smtp = Extract<MailChoice, { name: "smtp" }>;
type SmtpClient = { sendMail: (m: Record<string, unknown>) => Promise<unknown> };

/** SendGrid's own SMTP relay takes its settings in a header; the HTTP call below sends the same "no click tracking". */
const isSendGridRelay = (host: string) => /(^|\.)sendgrid\.net$/i.test(host.trim());
const SENDGRID_NO_CLICK_TRACKING = JSON.stringify({ filters: { clicktrack: { settings: { enable: 0, enable_text: false } } } });

// one SMTP connection pool for the process, rebuilt when the settings change
let smtp: { key: string; client: SmtpClient } | null = null;

async function smtpClient(c: Smtp): Promise<SmtpClient> {
  const key = JSON.stringify([c.host, c.port, c.secure, c.user, c.pass]);
  if (smtp?.key === key) return smtp.client;
  // imported here, not at the top: only a send over SMTP needs it
  const { default: nodemailer } = await import("nodemailer");
  const client = nodemailer.createTransport({
    host: c.host,
    port: c.port,
    secure: c.secure,
    ...(c.user && c.pass ? { auth: { user: c.user, pass: c.pass } } : {}),
    connectionTimeout: TIMEOUT_MS,
    greetingTimeout: TIMEOUT_MS,
    socketTimeout: TIMEOUT_MS,
  }) as SmtpClient;
  smtp = { key, client };
  return client;
}

async function post(service: string, url: string, apiKey: string, body: unknown): Promise<void> {
  const response = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (response.ok) return;
  // the service's own reason ("domain not verified", "sender not allowed") is about the request, never our message
  const detail = await response.text().catch(() => "");
  throw new Error(`${service} answered ${response.status}: ${detail.slice(0, 500) || "no detail"}`);
}

async function send(c: MailChoice, m: MailMessage): Promise<void> {
  if (c.name === "console") return;
  if (c.name === "smtp") {
    const client = await smtpClient(c);
    await client.sendMail({
      from: c.from,
      to: m.to,
      subject: m.subject,
      text: m.text,
      ...(m.html ? { html: m.html } : {}),
      ...(m.replyTo ? { replyTo: m.replyTo } : {}),
      ...(isSendGridRelay(c.host) ? { headers: { "X-SMTPAPI": SENDGRID_NO_CLICK_TRACKING } } : {}),
    });
    return;
  }
  if (c.name === "sendgrid") {
    await post("SendGrid", "https://api.sendgrid.com/v3/mail/send", c.apiKey, {
      personalizations: [{ to: [{ email: m.to }] }],
      from: parseFrom(c.from),
      subject: m.subject,
      content: [{ type: "text/plain", value: m.text }, ...(m.html ? [{ type: "text/html", value: m.html }] : [])],
      // no click tracking: it would rewrite the private link into a redirect through SendGrid's own servers
      tracking_settings: { click_tracking: { enable: false, enable_text: false } },
      ...(m.replyTo ? { reply_to: { email: m.replyTo } } : {}),
    });
    return;
  }
  await post("Resend", "https://api.resend.com/emails", c.apiKey, {
    from: c.from,
    to: [m.to],
    subject: m.subject,
    text: m.text,
    ...(m.html ? { html: m.html } : {}),
    ...(m.replyTo ? { reply_to: m.replyTo } : {}),
  });
}

/** Whether email is set up: the pages word themselves by it ("They get an email…" or "pass the link on yourself"). */
export function mailOn(): boolean {
  return chooseMail(process.env).name !== "console";
}

/** Send one message and say what happened. Never throws. */
export async function deliver(message: MailMessage): Promise<MailOutcome> {
  const choice = chooseMail(process.env);
  const dev = process.env.NODE_ENV !== "production";
  const to = dev ? message.to : maskEmail(message.to);
  if (choice.name === "console") {
    // on a developer's machine the message is printed, so the flow can be followed with no mail service at all
    if (dev) console.warn(`\n[mail] NOT SENT (${choice.why}) → ${to}\n${message.subject}\n\n${message.text}\n`);
    else console.warn(`[mail] not sent to ${to}: ${choice.why}.`);
    return "logged";
  }
  try {
    await send(choice, message);
    if (dev) console.info(`[mail] sent by ${choice.name} → ${to}: ${message.subject}`);
    return "sent";
  } catch (error) {
    // the server's or service's own words explain a refusal ("535 authentication failed", "sender rejected");
    // the password and the message body are in neither
    console.error(`[mail] ${choice.name} refused the message to ${to}: ${error instanceof Error ? error.message : String(error)}`);
    return "failed";
  }
}
