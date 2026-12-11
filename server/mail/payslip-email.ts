import { dayMonthYear } from "../payroll/overview";
import { formatAbn, hours, money } from "../payroll/format";
import { leaveDatesText } from "../payroll/leave-book";
import type { Payslip } from "../payroll/types";
import { escapeHtml, oneLine, type MailMessage } from "./mail-core";

/**
 * Someone's payslip by email (2026-12-11, as Xero's). Pure. It says what `Slip` (components/payslip) shows, in the
 * message itself. What is only for the firm (`stp`, `taxable`, account codes) is left out.
 */
export function payslipEmail(v: { to: string; first: string; name: string; employer: { name: string; abn: string | null; salary: boolean; basis: boolean }; slip: Payslip }): MailMessage {
  const { slip: s, employer } = v;
  const business = oneLine(employer.name, 100) || "Your employer";
  const dates = leaveDatesText(s.start, s.end);
  const facts: [string, string][] = [
    ["Employee", v.name],
    ["Pay period", dates],
    ["Paid", dayMonthYear(s.pay)],
    ...(employer.basis ? ([["Employment", s.typeLabel]] as [string, string][]) : []),
    ["Classification", s.cls || "–"],
    ...(employer.salary && s.salary ? ([["Annual salary", money(s.salary)]] as [string, string][]) : []),
  ];
  const adds = (kind: "pre" | "post" | "reimb") => s.adds?.filter((a) => a.kind === kind) ?? [];
  /** A line, what it was worked out from, and its amount; "sum" lines are bold. */
  const rows: [string, string, string, "sum"?][] = [
    ...s.lines.map((l): [string, string, string] => [l.l, l.h ? `${hours(l.h)}${l.rate ? ` × ${money(l.rate, 4).replace(/0{1,2}$/, "")}` : ""}` : "", money(l.amt)]),
    ["Gross pay", "", money(s.gross), "sum"],
    ...adds("pre").map((a): [string, string, string] => [`${a.l} (before tax)`, "", money(-a.amt)]),
    ["PAYG tax", "", money(-s.tax)],
    ...adds("post").map((a): [string, string, string] => [a.l, "", money(-a.amt)]),
    ...adds("reimb").map((a): [string, string, string] => [a.l, "", money(a.amt)]),
    ["Net pay", "", money(s.net), "sum"],
  ];
  const fund = `Superannuation${s.fund ? `, ${s.fund}` : ", fund details pending"}${s.member ? ` (member ${s.member})` : ""}`;
  const balances = s.balances ?? [];
  const ask = `Questions about your pay? Ask ${business} directly.`;

  const text = [
    `Hi ${oneLine(v.first, 60)},`,
    "",
    `Here is your payslip from ${business}${employer.abn ? ` (ABN ${formatAbn(employer.abn)})` : ""}.`,
    "",
    ...facts.map(([k, x]) => `${k}: ${x}`),
    "",
    ...rows.map(([l, how, amt]) => `${l}${how ? ` (${how})` : ""}: ${amt}`),
    "",
    `${fund}: ${money(s.sup)}`,
    ...(balances.length ? ["", "Leave, in hours", ...balances.map((b) => `${b.l}: ${hours(b.built)} built up, ${hours(b.took)} taken, ${hours(b.left)} left`)] : []),
    "",
    ask,
  ].join("\n");

  const e = escapeHtml;
  const td = (inner: string, right = false, bold = false) => `<td style="padding:7px 0;border-top:1px solid #eef1f8;font-size:14px;line-height:1.45;color:#27325f;${right ? "text-align:right;white-space:nowrap;padding-left:12px;" : ""}${bold ? "font-weight:600;" : ""}">${inner}</td>`;
  const th = (inner: string, right = false) => `<th style="padding:0 0 7px;font-size:12.5px;font-weight:600;color:#5b6690;text-align:${right ? "right" : "left"}">${inner}</th>`;
  const html = [
    `<div style="margin:0;padding:24px 12px;background:#f3f5fa;font-family:'Plus Jakarta Sans',Segoe UI,Helvetica,Arial,sans-serif">`,
    `<div style="max-width:600px;margin:0 auto;padding:28px;border:1px solid #e3e8f4;border-radius:14px;background:#ffffff">`,
    `<h1 style="margin:0;font-size:20px;line-height:1.3;font-weight:600;color:#27325f">${e(business)}</h1>`,
    `<p style="margin:4px 0 20px;font-size:13px;color:#5b6690">${employer.abn ? `ABN ${e(formatAbn(employer.abn))}. ` : ""}Payslip for ${e(dates)}</p>`,
    `<table role="presentation" style="width:100%;border-collapse:collapse;margin:0 0 22px">${facts.map(([k, x]) => `<tr>${td(e(k))}${td(e(x), true)}</tr>`).join("")}</table>`,
    `<table style="width:100%;border-collapse:collapse;margin:0 0 22px"><tr>${th("Earnings")}${th("Hours", true)}${th("Amount", true)}</tr>${rows.map(([l, how, amt, sum]) => `<tr>${td(e(l), false, !!sum)}${td(e(how), true)}${td(e(amt), true, !!sum)}</tr>`).join("")}</table>`,
    `<table role="presentation" style="width:100%;border-collapse:collapse;margin:0 0 22px"><tr>${td(e(fund))}${td(e(money(s.sup)), true, true)}</tr></table>`,
    balances.length ? `<table style="width:100%;border-collapse:collapse;margin:0 0 22px"><tr>${th("Leave, in hours")}${th("Built up", true)}${th("Taken", true)}${th("Balance", true)}</tr>${balances.map((b) => `<tr>${td(e(b.l))}${td(hours(b.built), true)}${td(hours(b.took), true)}${td(hours(b.left), true)}</tr>`).join("")}</table>` : "",
    `<p style="margin:0;font-size:13px;line-height:1.5;color:#5b6690">${e(ask)}</p>`,
    `</div></div>`,
  ].join("");
  return { to: v.to, subject: oneLine(`Your payslip from ${business}, ${dates}`), text, html };
}
