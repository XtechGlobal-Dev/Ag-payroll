/**
 * Payslips (the employee page's Payslips tab, 2026-12-10). There is one saved pay run at a time, so a payslip is
 * kept on the employee when the run is confirmed and stays there when the next run is generated. Pure.
 */
import { EMPLOYMENT_TYPE_NAME } from "./award";
import { periodEnd } from "./dates";
import { compute, runEmployees } from "./engine";
import { payg } from "./payg";
import type { AppState, Employee, PayLine, Payslip, Settings } from "./types";

const iso = (d: Date | null): string => (d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}` : "");

/** A line's name on a payslip. Family violence leave must never be named on one, so it reads as ordinary hours. */
const lineName = (x: PayLine): string => (x.k === "fdv" ? "Weekday ordinary" : x.l);

/** An employee's payslip for the saved pay period, from the engine's own figures. */
export function payslipFor(e: Employee, settings: Settings, run: string): Payslip {
  const c = compute(e, settings);
  const p = payg(e, c, settings);
  return {
    run,
    start: settings.start,
    end: iso(periodEnd(settings)),
    pay: settings.pay,
    freq: settings.freq,
    lines: c.all.filter((x) => x.amt !== 0).map((x) => ({ l: lineName(x), h: x.h, rate: x.rate, amt: x.amt })),
    gross: c.gross,
    tax: p.tax,
    net: p.net,
    sup: p.sup,
    fund: e.fund,
    member: e.member,
    cls: e.cls,
    typeLabel: EMPLOYMENT_TYPE_NAME[e.type],
  };
}

/**
 * Bring everyone's payslips in line with the saved pay run. A confirmed run gives each person in it a payslip; a
 * run that is back in draft, or someone taken out of it, loses that run's payslip until it is confirmed again.
 * Other runs' payslips are left alone. A payslip belongs to the run when it carries its id, or is for the same
 * period (the run was discarded and generated again).
 */
export function syncPayslips(state: AppState): void {
  const run = state.run;
  if (!run) return;
  const { start } = state.settings;
  const id = run.id ?? `${start}|${state.settings.pay}`;
  const paid = new Set(run.status === "gross" ? runEmployees(state).map((e) => e.id) : []);
  for (const e of state.emps) {
    const had = e.rec?.slips ?? [];
    const rest = had.filter((s) => s.run !== id && s.start !== start);
    if (paid.has(e.id)) rest.push(payslipFor(e, state.settings, id));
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
