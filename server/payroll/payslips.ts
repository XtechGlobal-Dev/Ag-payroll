/**
 * Payslips (the employee page's Payslips tab, 2026-12-10). There is one saved pay run at a time, so a payslip is
 * kept on the employee when the run is confirmed and stays there when the next run is generated. Pure.
 */
import { EMPLOYMENT_TYPE_NAME } from "./award";
import { leaveLine } from "./bring-in";
import { onOpenCalendar } from "./calendars";
import { periodEnd } from "./dates";
import { compute, runEmployees } from "./engine";
import { r2 } from "./format";
import { accruedInPay, leaveBalance, leaveSettings } from "./leave-book";
import { sealedView } from "./locked-run";
import { payg } from "./payg";
import { payInputsOf } from "./pay-inputs";
import { stpParts } from "./stp-codes";
import type { AppState, Brought, Employee, LeaveKey, PayLine, Payslip, Settings } from "./types";

const iso = (d: Date | null): string => (d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}` : "");

/** A line's name on a payslip. Family violence leave must never be named on one, so it reads as ordinary hours. */
const lineName = (x: PayLine): string => (x.k === "fdv" ? "Weekday ordinary" : x.l);

/**
 * Hours of each kind of leave on a pay. Unpaid kinds share lines, so only the ones with a line of their own are
 * told apart. Family violence leave is left out: nothing kept with a payslip names it.
 */
function tookIn(lines: readonly PayLine[]): Payslip["took"] {
  const out: Payslip["took"] = {};
  for (const k of ["al", "pl", "cl", "lsl", "ucl", "ul"] as LeaveKey[]) {
    const h = lines.find((x) => x.k === leaveLine(k))?.h ?? 0;
    if (h > 0) out[k] = h;
  }
  return out;
}

/**
 * An employee's payslip for the saved pay period, from the engine's own figures. `brought` is the leave and the
 * timesheet the run put on them.
 */
export function payslipFor(e: Employee, settings: Settings, run: string, brought?: Brought): Payslip {
  const c = compute(e, settings);
  const p = payg(e, c, settings);
  const ordinary = Math.min(c.ordW + c.paidL, c.expected ?? Infinity);
  const accrued: Payslip["accrued"] = {};
  for (const t of e.rec?.leave?.types ?? []) {
    // an unscheduled pay is on top of the period's own, which builds up the fixed amounts
    const h = settings.back && t.method !== "ordinary" ? 0 : accruedInPay(t, e, ordinary, c.ppy);
    if (h > 0 && t.key !== "fdv") accrued[t.key] = h;
  }
  const took = tookIn(c.lines) ?? {};
  for (const x of e.cash ?? []) took[x.key] = r2((took[x.key] ?? 0) + x.h);
  // leaving, their unused leave is paid out
  const last = p.final ? payInputsOf(e, run).final : undefined;
  if (last?.al) took.al = r2((took.al ?? 0) + last.al);
  if (last?.lsl) took.lsl = r2((took.lsl ?? 0) + last.lsl);
  const kinds = leaveSettings(settings.leaveItems);
  const lines = c.all.filter((x) => x.amt !== 0).map((x) => ({ k: x.k, l: lineName(x), h: x.h, rate: x.rate, amt: x.amt, account: x.account }));
  // the firm's own leave types share a line with one of Payroll's: the payslip names them
  for (const [id, h] of Object.entries(brought?.reqs ?? {})) {
    const r = e.rec?.leave?.requests.find((q) => q.id === id);
    const kind = r && kinds.find((t) => t.key === r.key && t.own);
    if (!r || !kind) continue;
    const on = leaveLine(r.key, settings.leaveItems);
    const shared = took[on as LeaveKey];
    if (shared) took[on as LeaveKey] = r2(Math.max(0, shared - h));
    took[r.key] = r2((took[r.key] ?? 0) + h);
    const at = lines.findIndex((x) => x.k === on && x.h > 0);
    if (at < 0) continue;
    const line = lines[at];
    const part = Math.min(h, line.h);
    const amt = part === line.h ? line.amt : r2((line.amt * part) / line.h);
    if (part === line.h) lines.splice(at, 1);
    else lines[at] = { ...line, h: r2(line.h - part), amt: r2(line.amt - amt) };
    const same = lines.find((x) => x.l === kind.label && x.rate === line.rate);
    if (same) Object.assign(same, { h: r2(same.h + part), amt: r2(same.amt + amt) });
    else lines.splice(at, 0, { ...line, k: r.key, l: kind.label, h: part, amt });
  }
  const end = iso(periodEnd(settings));
  // the balance of each type that payslips show, at the end of the period
  const book = e.rec?.leave;
  const others = (e.rec?.slips ?? []).filter((s) => s.run !== run && (s.end < end || (s.end === end && (!!s.extra || !!settings.back))));
  const balances = (book?.types ?? []).flatMap((t) => {
    const kind = kinds.find((k) => k.key === t.key);
    if (!kind?.show) return [];
    const left = leaveBalance(book!.types, book!.requests.filter((r) => r.start <= end), t.key, end, e, "", [...others, { start: settings.start, end, leave: brought?.reqs ?? {}, took, accrued }]);
    return [{ l: kind.label, built: accrued[t.key] ?? 0, took: took[t.key] ?? 0, left: (t.key === "al" && last?.al) || (t.key === "lsl" && last?.lsl) ? 0 : (left ?? 0) }];
  });
  return {
    run,
    start: settings.start,
    end,
    pay: settings.pay,
    freq: settings.freq,
    lines: lines.map(({ l, h, rate, amt, account }) => ({ l, h, rate, amt, ...(account ? { account } : {}) })),
    ...(settings.back ? { extra: true } : {}),
    taxable: p.taxable,
    ote: p.superBase,
    stp: stpParts(e, c, p.adds, settings, p.final),
    ...(e.basis === "salary" && e.type !== "cas" && e.salary > 0 ? { salary: e.salary } : {}),
    ...(balances.length ? { balances } : {}),
    gross: c.gross,
    tax: p.tax,
    net: p.net,
    sup: p.sup,
    fund: e.fund,
    member: e.member,
    cls: e.cls,
    typeLabel: EMPLOYMENT_TYPE_NAME[e.type],
    ...(p.adds.length ? { adds: p.adds.map(({ id: _id, ...a }) => a) } : {}),
    leave: brought?.reqs ?? {},
    took,
    accrued,
    ...(brought?.sheet ? { sheet: brought.sheet.id } : {}),
    ...(p.final && last ? { final: { id: last.id, tax: p.final.tax, free: p.final.free } } : {}),
  };
}

/**
 * Bring everyone's payslips in line with the saved pay run. A confirmed run gives each person in it a payslip; a
 * run that is back in draft, or someone taken out of it, loses that run's payslip until it is confirmed again.
 * Other runs' payslips are left alone. A payslip belongs to the run when it carries its id, or is for the same
 * period of their own pay calendar (the run was discarded and generated again). An unscheduled run's are only the
 * ones that carry its id, or the one it had before it was edited (`redo`).
 */
export function syncPayslips(state: AppState): void {
  const run = state.run;
  if (!run) return;
  const { start } = state.settings;
  const id = run.id ?? `${start}|${state.settings.pay}`;
  const paid = new Set(run.status === "gross" ? runEmployees(state).map((e) => e.id) : []);
  // a confirmed run is locked: its payslips say what it paid, whatever has changed since
  const view = sealedView(state);
  for (const [at, e] of state.emps.entries()) {
    const had = e.rec?.slips ?? [];
    const rest = had.filter((s) => s.run !== id && s.run !== run.redo && !(!run.extra && !s.extra && s.start === start && onOpenCalendar(state, e)));
    if (paid.has(e.id)) rest.push((run.paid && had.find((s) => s.run === id)) || { ...payslipFor(view.emps[at], view.settings, id, run.brought?.[e.id]), ...(run.edited?.[e.id] ? { edited: run.edited[e.id] } : {}) });
    else if (rest.length === had.length) continue;
    rest.sort((a, b) => (a.pay < b.pay ? 1 : a.pay > b.pay ? -1 : 0));
    const rec = { ...e.rec };
    if (rest.length) rec.slips = rest;
    else delete rec.slips;
    if (Object.keys(rec).length) e.rec = rec;
    else delete e.rec;
  }
}

/** An employee's payslips, newest pay day first, including a run confirmed but not saved since payslips began. */
export function payslipsOf(state: AppState, e: Employee): Payslip[] {
  const one = { ...e };
  syncPayslips({ ...state, emps: state.emps.map((x) => (x.id === e.id ? one : { ...x })) });
  return one.rec?.slips ?? [];
}
