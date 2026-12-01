import "server-only";
import { authEnv } from "@server/config/env";
import { LIMITS } from "./constants";

export interface Email {
  to: string;
  subject: string;
  text: string;
}

/**
 * True once a real email provider is connected. While false, emails are only printed to the server terminal
 * (and .next/dev/logs/next-development.log), and the Companies page shows a new company's sign-in details on
 * screen once, so the CA can pass them on. Set it to true in the same change that connects Resend, SES or SMTP.
 */
export const EMAIL_DELIVERED = false;

/**
 * Sends an email. For now it prints to the server terminal (no provider yet).
 * To go live, replace the body with a call to Resend, SES or SMTP and set EMAIL_DELIVERED; nothing else needs to change.
 * Returns whether the email really went out.
 */
export async function sendEmail(email: Email): Promise<{ delivered: boolean }> {
  const line = "─".repeat(64);
  console.info(`\n${line}\n📧  EMAIL (console transport, not really sent)\nTo:      ${email.to}\nSubject: ${email.subject}\n\n${email.text}\n${line}\n`);
  return { delivered: EMAIL_DELIVERED };
}

export function otpEmail(to: string, code: string, purpose: "verify_email" | "reset_password"): Email {
  const what = purpose === "verify_email" ? "verify your email for TAXUP" : "reset your TAXUP password";
  return {
    to,
    subject: purpose === "verify_email" ? `${code} is your TAXUP verification code` : `${code} is your TAXUP password reset code`,
    text: `Use this code to ${what}:\n\n    ${code}\n\nIt expires in ${LIMITS.otpMinutes} minutes. If you did not ask for it, you can ignore this email.`,
  };
}

export function companyInviteEmail(opts: { to: string; contactName: string; companyName: string; caName: string; firmName: string | null; tempPassword: string }): Email {
  const from = opts.firmName ? `${opts.caName} (${opts.firmName})` : opts.caName;
  return {
    to: opts.to,
    subject: `${from} added ${opts.companyName} to TAXUP`,
    text:
      `Hi ${opts.contactName},\n\n${from} has set up ${opts.companyName} on TAXUP for payroll.\n\n` +
      `Sign in:            ${authEnv.appUrl}/login\nEmail:              ${opts.to}\nTemporary password: ${opts.tempPassword}\n\n` +
      `You will be asked to choose your own password when you first sign in. ` +
      `The temporary password stops working in ${LIMITS.tempPasswordDays} days; after that, ask your accountant to resend it.`,
  };
}
