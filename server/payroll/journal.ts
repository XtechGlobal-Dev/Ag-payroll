/**
 * A confirmed pay run as a ledger journal (2026-12-11, from Xero's posting). Pure. Accountant Genie has no way in
 * for a payroll journal yet, so this one is downloaded or typed in there by hand, then marked as entered.
 *
 * Wages and super are the expense; tax, deductions, super and the wages themselves are owed. The codes are the pay
 * line's own, else the ones on Payroll settings, Organisation.
 */
import { r2 } from "./format";
import type { RunFile } from "./pay-runs";
import { orgSettingsOf } from "./pay-settings";
import type { AppState } from "./types";

export interface JournalLine {
  /** "" when nobody has said which account. */
  code: string;
  what: string;
  debit: number;
  credit: number;
}
export interface Journal {
  date: string;
  ref: string;
  lines: JournalLine[];
  total: number;
  /** What has no account yet. `own`: it is on a pay item or a pay template, not on Payroll settings. */
  missing: { what: string; own: boolean }[];
  entered: { on: string; by: string } | null;
}

export function journalOf(state: AppState, file: RunFile): Journal {
  const org = orgSettingsOf(state).accounts;
  const lines = new Map<string, JournalLine>();
  const missing = new Map<string, boolean>();
  const put = (side: "debit" | "credit", code: string | undefined, what: string, amt: number, own = false) => {
    if (!amt) return;
    if (!code) missing.set(what, own);
    const key = `${side}|${code ?? ""}|${what}`;
    const at = lines.get(key) ?? { code: code ?? "", what, debit: 0, credit: 0 };
    at[side] = r2(at[side] + amt);
    lines.set(key, at);
  };
  for (const { slip } of file.pays) {
    for (const l of slip.lines) put("debit", l.account ?? org.wages, "Wages", l.amt);
    put("debit", org.superExp, "Superannuation expense", slip.sup);
    put("credit", org.payg, "PAYG tax", slip.tax);
    put("credit", org.super, "Superannuation payable", slip.sup);
    for (const a of slip.adds ?? []) {
      if (a.kind === "reimb") put("debit", a.account ?? org.wages, "Reimbursements", a.amt);
      else if (a.kind === "super") {
        put("debit", a.account ?? org.superExp, "Superannuation expense", a.amt);
        put("credit", a.liability ?? org.super, "Superannuation payable", a.amt);
      } else if (a.fund) put("credit", a.liability ?? org.super, "Superannuation payable", a.amt);
      else put("credit", a.account, a.l, a.amt, true);
    }
    put("credit", org.payable, "Wages payable", slip.net);
  }
  const list = [...lines.values()].sort((a, b) => (a.debit > 0 ? 0 : 1) - (b.debit > 0 ? 0 : 1));
  return {
    date: file.row.pay,
    ref: `Payroll ${file.row.start} to ${file.row.end}${file.row.extra ? ", unscheduled" : ""}`,
    lines: list,
    total: r2(list.reduce((n, l) => n + l.debit, 0)),
    missing: [...missing].map(([what, own]) => ({ what, own })),
    entered: state.books?.[file.row.id] ?? null,
  };
}

/** A heading row, then one for each line. */
export const journalRows = (j: Journal, nameOf: (code: string) => string): (string | number)[][] => [
  ["Date", "Reference", "Account code", "Account", "Description", "Debit", "Credit"],
  ...j.lines.map((l) => [j.date, j.ref, l.code, nameOf(l.code), l.what, l.debit || "", l.credit || ""]),
];

/** "Mark as entered in Accountant Genie", and the way back. Nothing in `data` is trusted. */
export function applyJournal(state: AppState, op: string, data: unknown, ctx: { today: string; who: string }, isRun: (id: string) => boolean): { ok: true; notice: string } | { ok: false; error: string } {
  const id = String((data as { run?: unknown } | null)?.run ?? "");
  if (!isRun(id)) return { ok: false, error: "That pay run is gone. Reload the page." };
  const { [id]: _had, ...rest } = state.books ?? {};
  if (op === "enter") {
    state.books = { ...rest, [id]: { on: ctx.today, by: ctx.who } };
    return { ok: true, notice: "The journal is marked as entered." };
  }
  if (op === "unenter") {
    if (Object.keys(rest).length) state.books = rest;
    else delete state.books;
    return { ok: true, notice: "The journal is marked as not entered." };
  }
  return { ok: false, error: "That can't be done here. Reload the page." };
}
