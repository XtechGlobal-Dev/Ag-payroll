/**
 * Superannuation (2026-12-11, from Xero's page of that name): what each confirmed pay run owes to people's super
 * funds, and by when. Pure. Payroll isn't connected to a super clearing house, so nothing is paid from here: a pay
 * run's super is *marked* as paid once it has been sent to the funds some other way.
 */
import { cap, r2 } from "./format";
import { businessDaysAfter, quarterDue } from "./payg";
import { withSlips } from "./pay-runs";
import { PAYDAY_SUPER_FROM } from "./tax-tables";
import type { AppState, Payslip } from "./types";

export interface SuperLine {
  id: string;
  name: string;
  photo: string;
  fund: string;
  member: string;
  amount: number;
}
export interface SuperRun {
  id: string;
  /** "Fortnightly". */
  freq: string;
  start: string;
  end: string;
  pay: string;
  /** The funds must have it by then. */
  due: string;
  amount: number;
  lines: SuperLine[];
  paid: { on: string; by: string } | null;
}
export type SuperStage = "due" | "late" | "paid";

const iso = (d: Date): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** When the super on a pay must reach the fund: 7 business days after pay day, or the old quarterly date. */
export const superDueOn = (pay: string): string => iso(pay >= PAYDAY_SUPER_FROM ? businessDaysAfter(pay, 7) : quarterDue(pay));

/** Everything a payslip sends to the fund: the guarantee, the employer's extra and their own contributions. */
export const superOn = (s: Pick<Payslip, "sup" | "adds">): number => r2(s.sup + (s.adds ?? []).reduce((n, a) => n + (a.fund ? a.amt : 0), 0));

export const superStage = (r: Pick<SuperRun, "paid" | "due">, today: string): SuperStage => (r.paid ? "paid" : r.due < today ? "late" : "due");

/** Every confirmed pay run with super in it, the newest pay day first. */
export function superRunsOf(state: AppState): SuperRun[] {
  const runs = new Map<string, SuperRun>();
  for (const e of withSlips(state).emps)
    for (const s of e.rec?.slips ?? []) {
      const amount = superOn(s);
      if (!(amount > 0)) continue;
      const run = runs.get(s.run) ?? { id: s.run, freq: cap(s.freq), start: s.start, end: s.end, pay: s.pay, due: superDueOn(s.pay), amount: 0, lines: [], paid: state.stp?.superPaid?.[s.run] ?? null };
      runs.set(s.run, run);
      run.amount = r2(run.amount + amount);
      run.lines.push({ id: e.id, name: e.name || "Unnamed employee", photo: typeof e.photo === "string" ? e.photo : "", fund: s.fund ?? "", member: s.member ?? "", amount });
    }
  for (const r of runs.values()) r.lines.sort((a, b) => a.name.localeCompare(b.name));
  return [...runs.values()].sort((a, b) => b.pay.localeCompare(a.pay) || b.start.localeCompare(a.start));
}

/** Makes one change on the Superannuation page. Nothing in `data` is trusted. */
export function applySuper(state: AppState, op: string, data: unknown, ctx: { today: string; who: string }): { ok: true; notice: string } | { ok: false; error: string } {
  const d = (data && typeof data === "object" ? data : {}) as Record<string, unknown>;
  const paid = { ...state.stp?.superPaid };
  if (op === "paid") {
    const ids = (Array.isArray(d.runs) ? d.runs : []).map(String);
    const runs = superRunsOf(state).filter((r) => ids.includes(r.id) && !r.paid);
    if (!runs.length) return { ok: false, error: "That pay run is gone or is marked already. Reload the page." };
    for (const r of runs) paid[r.id] = { on: ctx.today, by: ctx.who };
    state.stp = { ...state.stp, superPaid: paid };
    return { ok: true, notice: `The super for ${runs.length === 1 ? "that pay run is" : `${runs.length} pay runs is`} marked as paid.` };
  }
  if (op === "unpaid") {
    const id = String(d.run ?? "");
    if (!paid[id]) return { ok: false, error: "That pay run's super isn't marked as paid. Reload the page." };
    delete paid[id];
    state.stp = { ...state.stp, superPaid: paid };
    return { ok: true, notice: "The super is marked as not paid." };
  }
  return { ok: false, error: "That can't be done here. Reload the page." };
}
