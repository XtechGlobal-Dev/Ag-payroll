import { escapeHtml, oneLine, type MailMessage } from "./mail-core";

/** The email with someone's staff portal link (2026-12-11). Pure. Looks like the self-onboarding invite's. */
export function portalEmail(v: { to: string; first: string; business: string; url: string }): MailMessage {
  const business = oneLine(v.business, 100) || "Your employer";
  const first = oneLine(v.first, 60);
  const what = `${business} has set up a page for you: your payslips, your leave and your timesheets.`;
  const how = "Choose a password the first time you open it, and keep this link: it is how you get back in. It is private to you, so please don't pass it on.";
  const ignore = `Questions? Ask ${business} directly. If you weren't expecting this, you can ignore this email.`;
  const text = [`Hi ${first},`, "", what, "", "Open it here:", v.url, "", how, "", ignore].join("\n");

  const p = (inner: string) => `<p style="margin:0 0 16px;font-size:15px;line-height:1.55;color:#27325f">${inner}</p>`;
  const small = (inner: string) => `<p style="margin:0 0 16px;font-size:13px;line-height:1.5;color:#5b6690">${inner}</p>`;
  const url = escapeHtml(v.url);
  const html = [
    `<div style="margin:0;padding:24px 12px;background:#f3f5fa;font-family:'Plus Jakarta Sans',Segoe UI,Helvetica,Arial,sans-serif">`,
    `<div style="max-width:520px;margin:0 auto;padding:28px 28px 12px;border:1px solid #e3e8f4;border-radius:14px;background:#ffffff">`,
    `<h1 style="margin:0 0 16px;font-size:20px;line-height:1.3;font-weight:600;color:#27325f">Hi ${escapeHtml(first)}</h1>`,
    p(escapeHtml(what)),
    `<p style="margin:0 0 20px"><a href="${url}" style="display:inline-block;padding:12px 22px;border-radius:10px;background:#1730d8;color:#ffffff;font-size:15px;font-weight:600;text-decoration:none">Open my page</a></p>`,
    small(`Or copy this link into your browser:<br><a href="${url}" style="color:#1730d8;word-break:break-all">${url}</a>`),
    small(escapeHtml(how)),
    small(escapeHtml(ignore)),
    `</div></div>`,
  ].join("");
  return { to: v.to, subject: oneLine(`Your payslips and leave at ${business}`), text, html };
}
