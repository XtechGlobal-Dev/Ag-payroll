/**
 * Payroll reports (2026-12-11, from Xero's fifteen): what was paid, owed and worked across dates, worked out from
 * the confirmed payslips, the leave and the timesheets. Pure. A report is a plain table, so the page can show it,
 * print it and save it as a CSV file. No report has a TFN or an account number in it, and family violence leave is
 * "Special leave", as everywhere.
 */
import { employeeTabsOf } from "./employee-tabs";
import { cap, money, r2 } from "./format";
import { LEAVE_STAGE_LABEL, leaveBalance, leaveLabel, leaveSettings, leaveStage } from "./leave-book";
import { HOUR_TYPES } from "./award";
import { dayMonthYear, fyStartOf, shiftPeriods } from "./overview";
import { payRunsOf, withSlips } from "./pay-runs";
import { payRateText } from "./roster";
import { superDueOn, superRunsOf } from "./super-page";
import { stpPageOf, taxYearLabel, taxYearOf } from "./stp-year";
import { isIsoDay, sheetHours, sheetStage, sheetStageLabel } from "./timesheets";
import type { AppState, Employee, PayAdd, Payslip } from "./types";

/** What a report's dates mean: the pay day, days they touch, one day ("as at"), a whole financial year, or nothing. */
export type ReportDates = "pay" | "paid" | "touch" | "asat" | "year" | "none";
export const REPORTS = [
  { key: "activity-summary", group: "Pay", name: "Payroll activity summary", about: "What was paid, item by item: earnings, deductions, tax, super and net pay.", dates: "pay" },
  { key: "activity-details", group: "Pay", name: "Payroll activity details", about: "Every line of every payslip.", dates: "pay" },
  { key: "employee-summary", group: "Pay", name: "Payroll employee summary", about: "What each employee earned, the tax and super on it, and what they took home.", dates: "pay" },
  { key: "listing-summary", group: "Pay", name: "Transaction listing summary", about: "Each pay run, with its totals.", dates: "pay" },
  { key: "listing-details", group: "Pay", name: "Transaction listing details", about: "Each payslip in each pay run.", dates: "pay" },
  { key: "payment-summary", group: "Pay", name: "Payment summary details", about: "Each employee's totals for a financial year, as the ATO gets them.", dates: "year" },
  { key: "super-accruals", group: "Superannuation", name: "Superannuation accruals", about: "The super each pay owes to each fund, and when it is due.", dates: "pay" },
  { key: "super-payments", group: "Superannuation", name: "Superannuation payments", about: "The super marked as paid, by the day it was paid.", dates: "paid" },
  { key: "contacts", group: "Employees", name: "Employee contact details", about: "Email, phone, address and emergency contact.", dates: "none" },
  { key: "remuneration", group: "Employees", name: "Employee remuneration", about: "What each employee is paid today.", dates: "none" },
  { key: "leave-balances", group: "Leave", name: "Leave balances", about: "Hours of leave each employee has on a day you choose.", dates: "asat" },
  { key: "leave-requests", group: "Leave", name: "Leave requests", about: "Every request for leave, and where it stands.", dates: "touch" },
  { key: "leave-transactions", group: "Leave", name: "Leave transactions", about: "Leave built up and taken in each pay.", dates: "pay" },
  { key: "timesheet-summary", group: "Timesheets", name: "Timesheet summary", about: "Hours on timesheets for each employee, by where they stand.", dates: "touch" },
  { key: "timesheet-details", group: "Timesheets", name: "Timesheet details", about: "Hours on each timesheet, by earnings rate.", dates: "touch" },
] as const satisfies readonly { key: string; group: string; name: string; about: string; dates: ReportDates }[];
export const REPORT_GROUPS = ["Pay", "Superannuation", "Employees", "Leave", "Timesheets"] as const;
export type ReportKey = (typeof REPORTS)[number]["key"];
export const reportInfo = (key: string) => REPORTS.find((r) => r.key === key);

export type ReportCell = string | number;
export interface ReportHead {
  name: string;
  /** How its numbers are written: money, or hours. Words are left as they are. */
  as?: "money" | "hours";
}
export interface ReportRow {
  cells: readonly ReportCell[];
  /** A heading across the table, or a subtotal. */
  look?: "head" | "sum";
}
export interface ReportTable {
  heads: readonly ReportHead[];
  rows: readonly ReportRow[];
  total?: readonly ReportCell[];
  note?: string;
}
export interface ReportAsk {
  from: string;
  to: string;
  /** One employee's id; "" for everyone. */
  emp: string;
}

/* ---------- dates ---------- */

export const REPORT_SPANS = [
  ["fy", "This financial year"],
  ["fy-last", "Last financial year"],
  ["month", "This month"],
  ["month-last", "Last month"],
  ["quarter", "This quarter"],
  ["quarter-last", "Last quarter"],
] as const;
export type ReportSpan = (typeof REPORT_SPANS)[number][0];

const dayBefore = (d: string): string => new Date(Date.parse(`${d}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
/** The first and last day of one of the date ranges on offer. */
export function spanDates(span: ReportSpan, today: string): { from: string; to: string } {
  const back = span.endsWith("-last");
  const [first, months] = span.startsWith("fy")
    ? [fyStartOf(today), 12]
    : span.startsWith("quarter")
      ? [`${today.slice(0, 4)}-${String(Math.floor((+today.slice(5, 7) - 1) / 3) * 3 + 1).padStart(2, "0")}-01`, 3]
      : [`${today.slice(0, 7)}-01`, 1];
  const from = back ? shiftPeriods(first, "monthly", -months) : first;
  return { from, to: dayBefore(shiftPeriods(from, "monthly", months)) };
}
/** The range two dates are, if they are one of those on offer. */
export const spanOf = (from: string, to: string, today: string): ReportSpan | "" =>
  REPORT_SPANS.find(([k]) => {
    const d = spanDates(k, today);
    return d.from === from && d.to === to;
  })?.[0] ?? "";

/** The dates and employee in a report's address, made safe: this financial year (or today) when they aren't there. */
export function readAsk(state: AppState, dates: ReportDates, raw: { from?: unknown; to?: unknown; emp?: unknown }, today: string): ReportAsk {
  const fy = spanDates("fy", today);
  const day = (v: unknown, or: string) => (isIsoDay(String(v ?? "")) ? String(v) : or);
  let from = day(raw.from, fy.from);
  let to = day(raw.to, dates === "asat" ? today : fy.to);
  if (dates !== "asat" && from > to) [from, to] = [to, from];
  if (dates === "year") ({ from, to } = spanDates("fy", to));
  const emp = state.emps.some((e) => e.id === raw.emp) ? String(raw.emp) : "";
  return { from, to, emp };
}

/** What a report's dates say under its name. */
export const askText = (dates: ReportDates, a: ReportAsk, today: string): string =>
  dates === "year" ? `Financial year ${taxYearLabel(taxYearOf(a.to))}` : dates === "none" ? `As of ${dayMonthYear(today)}` : dates === "asat" ? `As at ${dayMonthYear(a.to)}` : `${dayMonthYear(a.from)} to ${dayMonthYear(a.to)}`;

/* ---------- the reports ---------- */

const nameOf = (e: Employee): string => e.name || "Unnamed employee";
const part = (s: Payslip, ...kinds: PayAdd["kind"][]): number => r2((s.adds ?? []).reduce((n, a) => n + (kinds.includes(a.kind) ? a.amt : 0), 0));
const superIn = (s: Payslip): number => r2(s.sup + part(s, "super"));
const add = (rows: readonly (readonly ReportCell[])[], i: number): number => r2(rows.reduce((n, r) => n + (typeof r[i] === "number" ? (r[i] as number) : 0), 0));
const plain = (rows: readonly (readonly ReportCell[])[]): ReportRow[] => rows.map((cells) => ({ cells }));
const MONEY = (name: string): ReportHead => ({ name, as: "money" });
const HOURS = (name: string): ReportHead => ({ name, as: "hours" });
const WORD = (name: string): ReportHead => ({ name });
const period = (s: { start: string; end: string }): string => `${dayMonthYear(s.start)} to ${dayMonthYear(s.end)}`;
const CONFIRMED = "Confirmed pay runs only, by their payment date.";

export function reportOf(state: AppState, key: ReportKey, ask: ReportAsk, today: string): ReportTable {
  const inDates = (d: string) => d >= ask.from && d <= ask.to;
  const touches = (x: { start: string; end: string }) => x.start <= ask.to && x.end >= ask.from;
  const emps = withSlips(state).emps.filter((e) => !ask.emp || e.id === ask.emp).sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
  /** Every payslip of the dates, the oldest first. */
  const pays = () =>
    emps
      .flatMap((e) => (e.rec?.slips ?? []).filter((s) => inDates(s.pay)).map((s) => ({ e, s })))
      .sort((a, b) => a.s.pay.localeCompare(b.s.pay) || a.s.run.localeCompare(b.s.run) || nameOf(a.e).localeCompare(nameOf(b.e)));
  const kinds = leaveSettings(state.settings.leaveItems);
  const leaveName = (k: string) => kinds.find((t) => t.key === k)?.label ?? "Leave";

  switch (key) {
    case "activity-summary": {
      const groups: [name: string, lines: Map<string, { h: number; amt: number }>][] = ["Earnings", "Deductions", "Reimbursements", "Tax", "Superannuation"].map((n) => [n, new Map()]);
      const put = (g: number, l: string, h: number, amt: number) => {
        const was = groups[g][1].get(l) ?? { h: 0, amt: 0 };
        groups[g][1].set(l, { h: r2(was.h + h), amt: r2(was.amt + amt) });
      };
      const list = pays();
      for (const { s } of list) {
        for (const l of s.lines) put(0, l.l, l.h, l.amt);
        for (const a of s.adds ?? []) put(a.kind === "reimb" ? 2 : a.kind === "super" ? 4 : 1, a.l, 0, a.amt);
        if (s.tax) put(3, "PAYG tax", 0, s.tax);
        if (s.sup) put(4, "Super guarantee", 0, s.sup);
      }
      const rows: ReportRow[] = [];
      for (const [name, lines] of groups) {
        if (!lines.size) continue;
        rows.push({ look: "head", cells: [name, "", ""] });
        for (const [l, v] of [...lines].sort((a, b) => a[0].localeCompare(b[0]))) rows.push({ cells: [l, v.h || "", v.amt] });
        rows.push({ look: "sum", cells: [`Total ${name.toLowerCase()}`, "", r2([...lines.values()].reduce((n, v) => n + v.amt, 0))] });
      }
      return { heads: [WORD("Pay item"), HOURS("Hours"), MONEY("Amount")], rows, total: ["Net pay", "", r2(list.reduce((n, p) => n + p.s.net, 0))], note: CONFIRMED };
    }
    case "activity-details": {
      const rows: ReportRow[] = [];
      const list = pays();
      for (const { e, s } of list) {
        const of = [nameOf(e), dayMonthYear(s.pay)];
        for (const l of s.lines) rows.push({ cells: [...of, "Earnings", l.l, l.h || "", l.h && l.rate ? l.rate : "", l.amt] });
        for (const a of s.adds ?? []) if (a.kind !== "super") rows.push({ cells: [...of, a.kind === "reimb" ? "Reimbursement" : "Deduction", a.l, "", "", a.kind === "reimb" ? a.amt : -a.amt] });
        if (s.tax) rows.push({ cells: [...of, "Tax", "PAYG tax", "", "", -s.tax] });
        if (s.sup) rows.push({ cells: [...of, "Super", "Super guarantee", "", "", s.sup] });
        for (const a of s.adds ?? []) if (a.kind === "super") rows.push({ cells: [...of, "Super", a.l, "", "", a.amt] });
        rows.push({ look: "sum", cells: [nameOf(e), dayMonthYear(s.pay), "Net pay", "", "", "", s.net] });
      }
      return {
        heads: [WORD("Employee"), WORD("Payment date"), WORD("Type"), WORD("Pay item"), HOURS("Hours"), MONEY("Rate"), MONEY("Amount")],
        rows,
        total: ["Net pay for everyone", "", "", "", "", "", r2(list.reduce((n, p) => n + p.s.net, 0))],
        note: `${CONFIRMED} Super is paid on top, so it isn't part of net pay.`,
      };
    }
    case "employee-summary": {
      const list = pays();
      const rows = emps.flatMap((e) => {
        const own = list.filter((p) => p.e.id === e.id).map((p) => p.s);
        const sum = (f: (s: Payslip) => number) => r2(own.reduce((n, s) => n + f(s), 0));
        return own.length ? [[nameOf(e), sum((s) => s.gross), sum((s) => part(s, "pre", "post")), sum((s) => s.tax), sum((s) => part(s, "reimb")), sum((s) => s.net), sum(superIn)]] : [];
      });
      return { heads: [WORD("Employee"), ...["Earnings", "Deductions", "Tax", "Reimbursements", "Net pay", "Super"].map(MONEY)], rows: plain(rows), total: ["Total", ...[1, 2, 3, 4, 5, 6].map((i) => add(rows, i))], note: CONFIRMED };
    }
    case "listing-summary": {
      const runs = new Map(payRunsOf(state).map((r) => [r.id, r]));
      const by = new Map<string, Payslip[]>();
      for (const { s } of pays()) by.set(s.run, [...(by.get(s.run) ?? []), s]);
      const rows = [...by].map(([id, ss]): ReportCell[] => {
        const sum = (f: (s: Payslip) => number) => r2(ss.reduce((n, s) => n + f(s), 0));
        return [dayMonthYear(ss[0].pay), `${runs.get(id)?.freq ?? cap(ss[0].freq)}${ss[0].extra ? ", unscheduled" : ""}`, period(ss[0]), String(ss.length), sum((s) => s.gross), sum((s) => s.tax), sum(superIn), sum((s) => s.net)];
      });
      return { heads: [WORD("Payment date"), WORD("Pay run"), WORD("Pay period"), WORD("Employees"), ...["Wages", "Tax", "Super", "Net pay"].map(MONEY)], rows: plain(rows), total: ["Total", "", "", "", ...[4, 5, 6, 7].map((i) => add(rows, i))], note: CONFIRMED };
    }
    case "listing-details": {
      const rows = pays().map(({ e, s }): ReportCell[] => [dayMonthYear(s.pay), nameOf(e), period(s), s.gross, s.tax, superIn(s), s.net]);
      return { heads: [WORD("Payment date"), WORD("Employee"), WORD("Pay period"), ...["Wages", "Tax", "Super", "Net pay"].map(MONEY)], rows: plain(rows), total: ["Total", "", "", ...[3, 4, 5, 6].map((i) => add(rows, i))], note: CONFIRMED };
    }
    case "payment-summary": {
      const rows = stpPageOf(state, today, taxYearOf(ask.to))
        .rows.filter((r) => inDates(`${taxYearOf(ask.to)}-06-30`) && (!ask.emp || r.id === ask.emp))
        .map((r): ReportCell[] => [r.name, r.gross, r.tax, r.rfba, r.resc, r.sup, r.final ? (r.changed ? "Changed since" : dayMonthYear(r.final.on)) : "Not yet"]);
      return { heads: [WORD("Employee"), ...["Gross payments", "Tax withheld", "Reportable fringe benefits", "Reportable employer super", "Super"].map(MONEY), WORD("Finalised")], rows: plain(rows), total: ["Total", ...[1, 2, 3, 4, 5].map((i) => add(rows, i)), ""], note: "Confirmed pay runs paid in the financial year, with any opening balances. The figures are the Single Touch Payroll page's." };
    }
    case "super-accruals": {
      const rows = pays().flatMap(({ e, s }) => {
        const line = (type: string, amt: number): ReportCell[] => [nameOf(e), s.fund || "No fund yet", dayMonthYear(s.pay), type, dayMonthYear(superDueOn(s.pay)), amt];
        return [...(s.sup ? [line("Super guarantee", s.sup)] : []), ...(s.adds ?? []).filter((a) => a.fund && a.amt).map((a) => line(a.l, a.amt))];
      });
      rows.sort((a, b) => String(a[0]).localeCompare(String(b[0])));
      return { heads: [WORD("Employee"), WORD("Super fund"), WORD("Payment date"), WORD("Contribution"), WORD("Due to the fund"), MONEY("Amount")], rows: plain(rows), total: ["Total", "", "", "", "", add(rows, 5)], note: `${CONFIRMED} Employees' own contributions are in it.` };
    }
    case "super-payments": {
      const rows = superRunsOf(state)
        .filter((r) => r.paid && inDates(r.paid.on))
        .sort((a, b) => a.paid!.on.localeCompare(b.paid!.on) || a.pay.localeCompare(b.pay))
        .flatMap((r) => r.lines.filter((l) => !ask.emp || l.id === ask.emp).map((l): ReportCell[] => [dayMonthYear(r.paid!.on), dayMonthYear(r.pay), l.name, l.fund || "No fund yet", r.paid!.by, l.amount]));
      return { heads: [WORD("Paid on"), WORD("Payment date"), WORD("Employee"), WORD("Super fund"), WORD("Marked by"), MONEY("Amount")], rows: plain(rows), total: ["Total", "", "", "", "", add(rows, 5)], note: "Super marked as paid on the Superannuation page." };
    }
    case "contacts":
      return {
        heads: ["Employee", "Job title", "Email", "Phone", "Address", "Emergency contact", "Status"].map(WORD),
        rows: plain(
          emps.map((e) => {
            const p = e.personal;
            return [
              nameOf(e),
              e.title,
              e.email ?? "",
              [p?.mobile, p?.phone].filter(Boolean).join(", "),
              p ? [p.addr1, p.addr2, [p.suburb, p.state, p.postcode].filter(Boolean).join(" ")].filter(Boolean).join(", ") : "",
              p ? [p.ename && `${p.ename}${p.erel ? ` (${p.erel})` : ""}`, p.ephone].filter(Boolean).join(", ") : "",
              e.inc === false ? "Past" : "Current",
            ];
          }),
        ),
      };
    case "remuneration":
      return {
        heads: [WORD("Employee"), WORD("Job title"), WORD("Employment"), WORD("Pay rate"), HOURS("Hours a week"), MONEY("In a year")],
        rows: plain(
          emps
            .filter((e) => e.inc !== false)
            .map((e) => {
              const rate = e.basis === "salary" ? +e.salary || 0 : +e.hourly || 0;
              const year = e.basis === "salary" ? rate : e.type === "cas" ? 0 : r2(rate * (+e.hpw || 0) * 52);
              return [nameOf(e), e.title, e.type === "ft" ? "Full-time" : e.type === "pt" ? "Part-time" : "Casual", rate ? payRateText(e.basis, rate) : "Not set", e.type === "cas" ? "" : +e.hpw || "", year || ""];
            }),
        ),
        note: "Current employees. An hourly employee's year is their rate, for their ordinary hours, over 52 weeks, before any loading or overtime. A casual's hours vary.",
      };
    case "leave-balances": {
      const rows = emps
        .filter((e) => e.inc !== false || ask.emp)
        .flatMap((e) => {
          const { types, requests } = employeeTabsOf(state, e).leave;
          const asked = requests.filter((r) => r.start <= ask.to);
          const slips = (e.rec?.slips ?? []).filter((s) => s.end <= ask.to);
          return types.flatMap((t): ReportCell[][] => {
            const left = leaveBalance(types, asked, t.key, ask.to, { type: e.type, hpw: e.hpw }, "", slips);
            return left === null || t.on > ask.to ? [] : [[nameOf(e), t.label ?? leaveName(t.key), r2(left)]];
          });
        });
      return { heads: [WORD("Employee"), WORD("Leave type"), HOURS("Hours")], rows: plain(rows), note: "Approved leave that starts after this day isn't taken off." };
    }
    case "leave-requests": {
      const rows = emps.flatMap((e) =>
        employeeTabsOf(state, e)
          .leave.requests.filter(touches)
          .sort((a, b) => a.start.localeCompare(b.start))
          .map((r): ReportCell[] => [nameOf(e), `${leaveLabel(r)}${r.kind === "cash" ? ", cashed out" : ""}`, dayMonthYear(r.start), dayMonthYear(r.end), r.total, LEAVE_STAGE_LABEL[leaveStage(r, today, e.rec?.slips ?? [])], r.decidedBy ?? ""]),
      );
      return { heads: [WORD("Employee"), WORD("Leave type"), WORD("First day"), WORD("Last day"), HOURS("Hours"), WORD("Status"), WORD("Decided by")], rows: plain(rows), total: ["Total", "", "", "", add(rows, 4), "", ""] };
    }
    case "leave-transactions": {
      const rows = pays()
        .flatMap(({ e, s }) =>
          [...new Set([...Object.keys(s.accrued ?? {}), ...Object.keys(s.took ?? {})])].flatMap((k): ReportCell[][] => {
            const built = r2((s.accrued as Record<string, number> | undefined)?.[k] ?? 0);
            const took = r2((s.took as Record<string, number> | undefined)?.[k] ?? 0);
            return built || took ? [[nameOf(e), leaveName(k), dayMonthYear(s.pay), built || "", took || ""]] : [];
          }),
        )
        .sort((a, b) => String(a[0]).localeCompare(String(b[0])) || String(a[1]).localeCompare(String(b[1])));
      return { heads: [WORD("Employee"), WORD("Leave type"), WORD("Payment date"), HOURS("Built up"), HOURS("Taken")], rows: plain(rows), total: ["Total", "", "", add(rows, 3), add(rows, 4)], note: `${CONFIRMED} Pays from before 11 December 2026 didn't keep their leave.` };
    }
    case "timesheet-summary": {
      const stages = ["draft", "pending", "approved", "processed", "declined"] as const;
      const rows = emps.flatMap((e): ReportCell[][] => {
        const own = (state.timesheets ?? []).filter((t) => t.emp === e.id && touches(t));
        if (!own.length) return [];
        const by = stages.map((k) => r2(own.filter((t) => sheetStage(t, e) === k).reduce((n, t) => n + sheetHours(t), 0)));
        return [[nameOf(e), ...by.map((h) => h || ""), r2(by.reduce((a, b) => a + b, 0))]];
      });
      return { heads: [WORD("Employee"), ...stages.map((k) => HOURS(sheetStageLabel(k))), HOURS("Total")], rows: plain(rows), total: ["Total", ...[1, 2, 3, 4, 5, 6].map((i) => add(rows, i))], note: "Timesheets whose period has a day in these dates, in hours." };
    }
    case "timesheet-details": {
      const rows = emps.flatMap((e) =>
        (state.timesheets ?? [])
          .filter((t) => t.emp === e.id && touches(t))
          .sort((a, b) => a.start.localeCompare(b.start))
          .flatMap((t) =>
            t.lines.map((l): ReportCell[] => [nameOf(e), period(t), HOUR_TYPES.find((h) => h.k === l.key)?.l ?? l.key, r2(l.hours.reduce((a, b) => a + b, 0)), sheetStageLabel(sheetStage(t, e))]),
          ),
      );
      return { heads: [WORD("Employee"), WORD("Period"), WORD("Earnings rate"), HOURS("Hours"), WORD("Status")], rows: plain(rows), total: ["Total", "", "", add(rows, 3), ""], note: "Timesheets whose period has a day in these dates." };
    }
  }
}

/** A cell as it is read: money and hours in their own way. */
export const reportCell = (v: ReportCell, as?: ReportHead["as"]): string => (typeof v !== "number" ? v : as === "hours" ? String(r2(v)) : money(v));
