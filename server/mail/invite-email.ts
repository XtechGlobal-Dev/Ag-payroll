import { dayMonthYear } from "../payroll/overview";
import { escapeHtml, oneLine, type MailMessage } from "./mail-core";

/**
 * The email an invited person gets (self-onboarding, 2026-12-09): who is asking, what for, by when, and their
 * private link. Pure. The link is the only way in to their page, so it is written whole in the plain text and is
 * the button in the HTML; nothing else about them is in the message.
 */
export function inviteEmail(v: {
  to: string;
  /** Their first name. */
  first: string;
  business: string;
  /** yyyy-mm-dd. */
  due: string;
  url: string;
  /** Who they can ask, when the firm gave someone. */
  contact?: { name: string; email: string; phone: string } | null;
}): MailMessage {
  const business = oneLine(v.business, 100) || "Your employer";
  const first = oneLine(v.first, 60);
  const by = dayMonthYear(v.due);
  const c = v.contact;
  const ask = c && (c.email || c.phone) ? `Questions? Ask ${[oneLine(c.name, 80), [c.email, c.phone].filter(Boolean).join(" or ")].filter(Boolean).join(" at ")}.` : `Questions? Ask ${business} directly.`;

  const text = [
    `Hi ${first},`,
    "",
    `${business} needs a few details from you before your first pay: your address and contact details, your tax file number, your super fund and your bank account.`,
    "",
    `Fill them in here by ${by}:`,
    v.url,
    "",
    "It takes about five minutes and needs no sign-in. The link is private to you, so please don't pass it on.",
    "",
    ask,
    "",
    "If you weren't expecting this, you can ignore this email.",
  ].join("\n");

  const p = (inner: string) => `<p style="margin:0 0 16px;font-size:15px;line-height:1.55;color:#27325f">${inner}</p>`;
  const url = escapeHtml(v.url);
  const html = [
    `<div style="margin:0;padding:24px 12px;background:#f3f5fa;font-family:'Plus Jakarta Sans',Segoe UI,Helvetica,Arial,sans-serif">`,
    `<div style="max-width:520px;margin:0 auto;padding:28px 28px 12px;border:1px solid #e3e8f4;border-radius:14px;background:#ffffff">`,
    `<h1 style="margin:0 0 16px;font-size:20px;line-height:1.3;font-weight:600;color:#27325f">Hi ${escapeHtml(first)}</h1>`,
    p(`${escapeHtml(business)} needs a few details from you before your first pay: your address and contact details, your tax file number, your super fund and your bank account.`),
    p(`Please fill them in by <b>${escapeHtml(by)}</b>. It takes about five minutes and needs no sign-in.`),
    `<p style="margin:0 0 20px"><a href="${url}" style="display:inline-block;padding:12px 22px;border-radius:10px;background:#1730d8;color:#ffffff;font-size:15px;font-weight:600;text-decoration:none">Fill in my details</a></p>`,
    `<p style="margin:0 0 16px;font-size:13px;line-height:1.5;color:#5b6690">Or copy this link into your browser:<br><a href="${url}" style="color:#1730d8;word-break:break-all">${url}</a></p>`,
    `<p style="margin:0 0 16px;font-size:13px;line-height:1.5;color:#5b6690">The link is private to you, so please don't pass it on. ${escapeHtml(ask)}</p>`,
    `<p style="margin:0 0 16px;font-size:13px;line-height:1.5;color:#5b6690">If you weren't expecting this, you can ignore this email.</p>`,
    `</div></div>`,
  ].join("");

  const replyTo = c?.email || undefined;
  return { to: v.to, subject: oneLine(`Your details for ${business}`), text, html, ...(replyTo ? { replyTo } : {}) };
}
