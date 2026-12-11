/**
 * Single Touch Payroll (2026-12-11, from Xero's): which pay runs have been reported to the ATO, and the year-end
 * finalisation. Pure. Payroll isn't connected to the ATO, so nothing is sent from here: a run is *marked* as
 * reported once it has been sent some other way, and finalising keeps the year's figures and who declared them.
 */
import { r2 } from "./format";
import { fyStartOf } from "./overview";
import { PRE_TAX_TYPE } from "./pay-inputs";
import { stpPayerOf, stpReportOf } from "./stp-file";
import { payRunsOf, withSlips, type RunRow } from "./pay-runs";
import type { AppState, Employee, Payslip, StpPayer } from "./types";

export interface StpRow {
  id: string;
  name: string;
  photo: string;
  /** What was taxed: gross pay after salary sacrifice, with the opening balances. */
  gross: number;
  tax: number;
  sup: number;
  /** Reportable employer super, and reportable fringe benefits. */
  resc: number;
  rfba: number;
  final: { on: string; by: string } | null;
  /** The figures moved since they were finalised. */
  changed: boolean;
}
export interface StpPage {
  /** "2027" is the 2026/27 tax year. */
  year: string;
  years: { id: string; label: string }[];
  /** Confirmed pay runs paid in the year, newest first. */
  runs: RunRow[];
  rows: StpRow[];
  payer: StpPayer;
}

/** "2026/27". */
export const taxYearLabel = (end: string): string => `${+end - 1}/${end.slice(2)}`;
/** The tax year a day is in, by the year it ends. */
export const taxYearOf = (day: string): string => String(+fyStartOf(day).slice(0, 4) + 1);
const inYear = (day: string, end: string): boolean => day >= `${+end - 1}-07-01` && day <= `${end}-06-30`;

/** Reportable employer super on a payslip: a sacrifice into their fund, and the employer's extra that counts as it. */
export const rescOf = (s: Payslip): number => (s.adds ?? []).reduce((n, a) => n + ((a.kind === "pre" && a.fund) || (a.kind === "super" && /RESC/.test(a.l)) ? a.amt : 0), 0);

function figures(e: Employee, year: string): Omit<StpRow, "id" | "name" | "photo" | "final" | "changed"> & { any: boolean } {
  const slips = (e.rec?.slips ?? []).filter((s) => inYear(s.pay, year));
  const open = e.rec?.opening && inYear(e.rec.opening.date, year) ? e.rec.opening : null;
  const lines = (f: (l: NonNullable<typeof open>["lines"][number]) => boolean) => (open?.lines ?? []).reduce((n, l) => n + (f(l) ? l.amount : 0), 0);
  const sum = (f: (s: Payslip) => number) => slips.reduce((n, s) => n + f(s), 0);
  const own = (l: { contrib?: string }) => /RESC|voluntary/i.test(l.contrib ?? "");
  // a contractor who isn't an employee is reported for their super only
  const superOnly = e.rec?.employment?.payee === "contractor" && e.rec.employment.income === "NON";
  return {
    any: slips.length > 0 || !!open,
    gross: superOnly ? 0 : r2(sum((s) => s.gross - (s.adds ?? []).reduce((n, a) => n + (a.kind === "pre" ? a.amt : 0), 0) - (s.final?.free ?? 0)) + lines((l) => l.kind === "earn" || l.kind === "leave") - lines((l) => l.kind === "ded" && l.type === PRE_TAX_TYPE)),
    tax: superOnly ? 0 : r2(sum((s) => s.tax) + (open?.tax ?? 0)),
    sup: r2(sum((s) => s.sup) + lines((l) => l.kind === "super" && !own(l))),
    resc: r2(sum(rescOf) + lines((l) => l.kind === "super" && /RESC/.test(l.contrib ?? ""))),
    rfba: 0,
  };
}

const keyOf = (r: Pick<StpRow, "gross" | "tax" | "sup" | "resc" | "rfba">): string => [r.gross, r.tax, r.sup, r.resc, r.rfba].join("|");

function rowsOf(state: AppState, year: string): StpRow[] {
  const kept = state.stp?.years?.[year] ?? {};
  return withSlips(state)
    .emps.flatMap((e): StpRow[] => {
      const { any, ...f } = figures(e, year);
      const k = kept[e.id];
      if (!any && !k) return [];
      const row = { ...f, resc: k?.resc ?? f.resc, rfba: k?.rfba ?? 0 };
      return [{ id: e.id, name: e.name || "Unnamed employee", photo: typeof e.photo === "string" ? e.photo : "", ...row, final: k?.final ? { on: k.final.on, by: k.final.by } : null, changed: !!k?.final && k.final.key !== keyOf(row) }];
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function stpPageOf(state: AppState, today: string, wanted = ""): StpPage {
  const ends = new Set([taxYearOf(today)]);
  for (const e of withSlips(state).emps) {
    for (const s of e.rec?.slips ?? []) ends.add(taxYearOf(s.pay));
    if (e.rec?.opening?.date) ends.add(taxYearOf(e.rec.opening.date));
  }
  const years = [...ends].sort().reverse();
  const year = years.includes(wanted) ? wanted : taxYearOf(today);
  return {
    year,
    years: years.map((id) => ({ id, label: taxYearLabel(id) })),
    runs: payRunsOf(state).filter((r) => r.status === "confirmed" && inYear(r.pay, year)),
    rows: rowsOf(state, year),
    payer: stpPayerOf(state),
  };
}

/* ---------- changes ---------- */

export type StpResult = { ok: true; notice: string } | { ok: false; error?: string; fieldErrors?: Record<string, string[]> };
export interface StpContext {
  /** yyyy-mm-dd. */
  today: string;
  who: string;
  /** The business's ABN, when Accountant Genie has one. */
  abn?: string | null;
}
type Data = Record<string, unknown>;
const text = (v: unknown, max: number): string => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const people = (n: number): string => (n === 1 ? "1 employee" : `${n} employees`);

/** Makes one change on the Single Touch Payroll page. Nothing in `data` is trusted. */
export function applyStp(state: AppState, op: string, data: unknown, ctx: StpContext): StpResult {
  const d: Data = data && typeof data === "object" ? (data as Data) : {};
  switch (op) {
    case "file": {
      const ids = (Array.isArray(d.runs) ? d.runs : []).map(String);
      const runs = payRunsOf(state).filter((r) => r.status === "confirmed" && ids.includes(r.id));
      if (!runs.length) return { ok: false, error: "That pay run is gone. Reload the page." };
      const ref = text(d.ref, 60);
      const filed = { ...state.stp?.filed };
      const ready = { ...state.stp?.ready };
      for (const r of runs) {
        filed[r.id] = { on: ctx.today, by: ctx.who, ref };
        delete ready[r.id];
      }
      state.stp = { ...state.stp, filed, ready };
      return { ok: true, notice: `${runs.length === 1 ? "The pay run is" : `${runs.length} pay runs are`} marked as reported.` };
    }
    case "ready": {
      const id = text(d.run, 80);
      const report = stpReportOf(state, id, ctx.abn ?? null);
      if (!report) return { ok: false, error: "That pay run is gone. Reload the page." };
      if (report.problems.length) return { ok: false, error: "Fix what the report still needs first." };
      if (d.declared !== true) return { ok: false, error: "Tick the declaration first." };
      state.stp = { ...state.stp, ready: { ...state.stp?.ready, [id]: { on: ctx.today, by: ctx.who } } };
      return { ok: true, notice: "The report is ready to lodge." };
    }
    case "unready": {
      const { [text(d.run, 80)]: _gone, ...ready } = state.stp?.ready ?? {};
      state.stp = { ...state.stp, ready };
      return { ok: true, notice: "The report is marked as not ready." };
    }
    case "payer": {
      const payer: StpPayer = { branch: text(d.branch, 3), contact: text(d.contact, 60), phone: text(d.phone, 20), email: text(d.email, 100), by: d.by === "agent" ? "agent" : "employer", agent: d.by === "agent" ? text(d.agent, 10).replace(/\s/g, "") : "" };
      const err: Record<string, string[]> = {};
      if (!/^\d{1,3}$/.test(payer.branch)) err.branch = ["Enter up to 3 digits. It is 001 unless the ATO gave you another."];
      if (!payer.contact) err.contact = ["Enter a name."];
      if (payer.phone.replace(/\D/g, "").length < 8 || /[^\d\s()+-]/.test(payer.phone)) err.phone = ["Enter a phone number, with its area code."];
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payer.email)) err.email = ["Enter an email address."];
      if (payer.by === "agent" && !/^\d{6,10}$/.test(payer.agent)) err.agent = ["Enter the agent number, digits only."];
      if (Object.keys(err).length) return { ok: false, fieldErrors: err };
      state.stp = { ...state.stp, payer: { ...payer, branch: payer.branch.padStart(3, "0") } };
      return { ok: true, notice: "The details for the ATO are saved." };
    }
    case "unfile": {
      const id = text(d.run, 80);
      if (!state.stp?.filed?.[id]) return { ok: false, error: "That pay run isn't marked as reported. Reload the page." };
      const { [id]: _gone, ...filed } = state.stp.filed;
      state.stp = { ...state.stp, filed };
      return { ok: true, notice: "The pay run is marked as not reported." };
    }
    case "amounts":
    case "finalise":
    case "undo": {
      const year = text(d.year, 4);
      const { rows, runs } = stpPageOf(state, ctx.today, year);
      if (!/^\d{4}$/.test(year) || stpPageOf(state, ctx.today, year).year !== year) return { ok: false, error: "That tax year has no pays. Reload the page." };
      const kept = { ...state.stp?.years?.[year] };
      const save = () => (state.stp = { ...state.stp, years: { ...state.stp?.years, [year]: kept } });
      if (op === "amounts") {
        const row = rows.find((r) => r.id === d.id);
        if (!row) return { ok: false, error: "That employee has no pays in the year. Reload the page." };
        const err: Record<string, string[]> = {};
        const figure = (k: "rfba" | "resc"): number => {
          const s = String(d[k] ?? "").replace(/[$,\s]/g, "");
          const n = !s ? 0 : /^\d+(\.\d{1,2})?$/.test(s) ? Number(s) : NaN;
          if (Number.isNaN(n)) err[k] = ["Enter an amount in dollars and cents."];
          return n;
        };
        const rfba = figure("rfba");
        const resc = figure("resc");
        if (Object.keys(err).length) return { ok: false, fieldErrors: err };
        const auto = figures(withSlips(state).emps.find((e) => e.id === row.id)!, year).resc;
        const { rfba: _a, resc: _b, ...rest } = kept[row.id] ?? {};
        kept[row.id] = { ...rest, ...(rfba ? { rfba } : {}), ...(resc !== auto ? { resc } : {}) };
        if (!Object.keys(kept[row.id]).length) delete kept[row.id];
        save();
        return { ok: true, notice: `${row.name}'s amounts are saved.` };
      }
      const ids = (Array.isArray(d.ids) ? d.ids : []).map(String);
      const chosen = rows.filter((r) => ids.includes(r.id));
      if (!chosen.length) return { ok: false, error: "Choose at least one employee." };
      if (op === "finalise") {
        if (!runs.some((r) => r.filed)) return { ok: false, error: `Mark at least one pay run of ${taxYearLabel(year)} as reported before you finalise.` };
        if (d.declared !== true) return { ok: false, error: "Tick the declaration first." };
        for (const r of chosen) kept[r.id] = { ...kept[r.id], final: { on: ctx.today, by: ctx.who, key: keyOf(r) } };
      } else
        for (const r of chosen) {
          const { final: _f, ...rest } = kept[r.id] ?? {};
          if (Object.keys(rest).length) kept[r.id] = rest;
          else delete kept[r.id];
        }
      save();
      return { ok: true, notice: op === "finalise" ? `${people(chosen.length)} finalised for ${taxYearLabel(year)}.` : `Finalisation is undone for ${people(chosen.length)}.` };
    }
    default:
      return { ok: false, error: "That can't be done here. Reload the page." };
  }
}
