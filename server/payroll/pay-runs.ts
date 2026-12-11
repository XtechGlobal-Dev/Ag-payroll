/**
 * Every pay run a business has had (2026-12-11, from Xero's Pay employees page). Pure. A confirmed run lives on as
 * the payslips it gave (`Employee.rec.slips`), so a past run is those payslips put back together by their run's id.
 * The drafts are the one on the pay run screen, and one for each other pay calendar, put aside (`AppState.parked`).
 */
import { bringIn, settleRun, takeOutAll } from "./bring-in";
import { calendarOf, calendarsOf, nextDates, openCalendar, openCalendarId } from "./calendars";
import { compute } from "./engine";
import { cap, r2 } from "./format";
import { newRunId, reopenRun, runConfirmed } from "./locked-run";
import { dayMonthYear, shiftPeriods } from "./overview";
import { payg } from "./payg";
import { syncPayslips } from "./payslips";
import type { AppState, Employee, PayFrequency, PayRun, Payslip, Settings, StpFiling } from "./types";
import { closeExtra, openExtra } from "./unscheduled";

export interface RunRow {
  id: string;
  /** "Fortnightly", or the pay calendar's own name. */
  freq: string;
  /** How often it pays. */
  every: PayFrequency;
  start: string;
  end: string;
  pay: string;
  people: number;
  wages: number;
  tax: number;
  sup: number;
  net: number;
  status: "draft" | "confirmed";
  /** The newest confirmed run of its pay frequency. */
  latest: boolean;
  /** It is on the pay run screen. */
  open: boolean;
  /** A draft put aside: its place in `AppState.parked`. */
  parked: string;
  /** An unscheduled pay run. */
  extra: boolean;
  /** Marked as reported to the ATO. */
  filed: StpFiling | null;
  /** Its report is checked and waiting to be lodged. */
  ready: boolean;
}
export interface RunPay {
  id: string;
  name: string;
  photo: string;
  /** Still on file, so their page opens. */
  slip: Payslip;
}
export interface RunFile {
  row: RunRow;
  pays: RunPay[];
}

const dayBefore = (d: string): string => new Date(Date.parse(`${d}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
const photoOf = (e: Employee): string => (typeof e.photo === "string" ? e.photo : "");
const FREQ: Record<PayFrequency, string> = { weekly: "Weekly", fortnightly: "Fortnightly", monthly: "Monthly" };

/** A pay period's name: "Week ending 28 Nov 2026". */
export const periodName = (every: PayFrequency, end: string): string => `${{ weekly: "Week", fortnightly: "Fortnight", monthly: "Month" }[every]} ending ${dayMonthYear(end)}`;

/** Everyone's payslips, including a run confirmed before payslips were kept. */
export function withSlips(state: AppState): AppState {
  const copy = { ...state, emps: state.emps.map((e) => ({ ...e })) };
  syncPayslips(copy);
  return copy;
}

/** Every confirmed run, newest pay day first. */
function confirmedRuns(state: AppState): RunFile[] {
  const runs = new Map<string, RunFile>();
  const now = state.run?.status === "gross" ? (state.run.id ?? `${state.settings.start}|${state.settings.pay}`) : "";
  for (const e of withSlips(state).emps)
    for (const s of e.rec?.slips ?? []) {
      const f =
        runs.get(s.run) ??
        ({
          row: { id: s.run, freq: FREQ[s.freq], every: s.freq, start: s.start, end: s.end, pay: s.pay, people: 0, wages: 0, tax: 0, sup: 0, net: 0, status: "confirmed", latest: false, open: s.run === now, parked: "", extra: !!s.extra, filed: state.stp?.filed?.[s.run] ?? null, ready: !!state.stp?.ready?.[s.run] },
          pays: [],
        } satisfies RunFile);
      runs.set(s.run, f);
      f.pays.push({ id: e.id, name: e.name || "Unnamed employee", photo: photoOf(e), slip: s });
      f.row.people++;
      for (const [k, n] of [["wages", s.gross], ["tax", s.tax], ["sup", s.sup], ["net", s.net]] as const) f.row[k] = r2(f.row[k] + n);
    }
  const list = [...runs.values()].sort((a, b) => b.row.pay.localeCompare(a.row.pay) || b.row.start.localeCompare(a.row.start));
  const seen = new Set<string>();
  for (const { row } of list) {
    if (row.extra) continue;
    row.latest = !seen.has(row.freq);
    seen.add(row.freq);
  }
  return list;
}

/** A draft's row: its figures as they stand. */
function draftRow(state: AppState, run: PayRun, settings: Settings, freq: string, parked: string): RunRow {
  const row: RunRow = { id: run.id ?? "", freq, every: settings.freq, start: settings.start, end: settings.start ? dayBefore(shiftPeriods(settings.start, settings.freq, 1)) : "", pay: settings.pay, people: 0, wages: 0, tax: 0, sup: 0, net: 0, status: "draft", latest: false, open: !parked, parked, extra: !!run.extra, filed: null, ready: false };
  for (const e of state.emps.filter((x) => run.ids.includes(x.id))) {
    const c = compute(e, settings);
    const p = payg(e, c, settings);
    row.people++;
    for (const [k, n] of [["wages", c.gross], ["tax", p.tax], ["sup", p.sup], ["net", p.net]] as const) row[k] = r2(row[k] + n);
  }
  return row;
}

/** Every pay run, drafts first, then the newest pay day. */
export function payRunsOf(state: AppState): RunRow[] {
  const cals = calendarsOf(state);
  const name = (id: string) => (cals.length > 1 ? cals.find((c) => c.id === id)?.name : undefined);
  const drafts: RunRow[] = [];
  // figures as they stand: with the leave and timesheets a draft takes in when it is open (one put aside lets go of them)
  if (state.run?.status === "draft") {
    const s = structuredClone(state);
    bringIn(s);
    drafts.push(draftRow(s, state.run, state.settings, name(openCalendarId(state)) ?? cap(state.settings.freq), ""));
  }
  for (const [key, run] of Object.entries(state.parked ?? {})) {
    const cal = calOf(key);
    const c = cals.find((x) => x.id === cal);
    if (!c) continue;
    const s = structuredClone(state);
    openParked(s, key);
    drafts.push(draftRow(s, run, s.settings, name(cal) ?? cap(c.freq), key));
  }
  drafts.sort((a, b) => b.pay.localeCompare(a.pay));
  return [...drafts, ...confirmedRuns(state).map((f) => f.row)];
}

/** One confirmed run with everyone's payslip. Null when there is no such run. */
export function payRunOf(state: AppState, id: string): RunFile | null {
  const f = confirmedRuns(state).find((x) => x.row.id === id);
  f?.pays.sort((a, b) => a.name.localeCompare(b.name));
  return f ?? null;
}

/* ---------- drafts put aside ---------- */

/** Where a draft is put aside: one of each kind for a pay calendar. */
const keyFor = (cal: string, run: Pick<PayRun, "extra">): string => (run.extra ? `x:${cal}` : cal);
const calOf = (key: string): string => key.replace(/^x:/, "");

/** People whose pay is in a draft that is put aside. */
export const inParked = (s: Pick<AppState, "parked">, id: string): boolean => Object.values(s.parked ?? {}).some((r) => r.ids.includes(id));

/**
 * Leaves the run on the pay run screen so another can open, on the calendar `next` (`extra`: an unscheduled one). A
 * draft is put aside, unless the new one is of the same kind and takes its place. A confirmed run's calendar waits
 * on its next period, except when a new one there is about to be given its dates.
 */
export function leaveRun(s: AppState, next: string, extra = false): void {
  const run = s.run;
  const at = openCalendarId(s);
  const other = next !== at || extra !== !!run?.extra;
  const own = nextDates(s);
  const draft = !!run && !runConfirmed(s);
  if (!draft) settleRun(s);
  takeOutAll(s);
  const left = closeExtra(s) ?? run;
  if (draft && other && left) {
    const { was: _was, ...rest } = left;
    s.parked = { ...s.parked, [keyFor(at, left)]: rest };
  }
  if (!draft && run && other) Object.assign(s.settings, own);
  s.run = null;
}

/** Puts aside drafts are kept for calendars there still are, other than the open one, and people still paid on them. */
export function tidyParked(s: AppState): void {
  if (!s.parked) return;
  const cals = calendarsOf(s);
  const out: Record<string, PayRun> = {};
  for (const [key, run] of Object.entries(s.parked)) {
    const cal = calOf(key);
    // one like it on the screen took its place
    const replaced = !!s.run && key === keyFor(openCalendarId(s), s.run);
    if (replaced || !cals.some((c) => c.id === cal) || !Array.isArray(run?.ids)) continue;
    const ids = run.ids.filter((id) => s.emps.some((e) => e.id === id && calendarOf(s, e).id === cal));
    if (ids.length) out[key] = { ...run, ids, status: "draft" };
  }
  if (Object.keys(out).length) s.parked = out;
  else delete s.parked;
}

export type RunResult = { ok: true; notice: string } | { ok: false; error: string };

/** "Continue" on a draft that was put aside: it opens on the pay run screen, and a draft there is put aside instead. */
export function openParked(s: AppState, key: string): RunResult {
  const run = s.parked?.[key];
  const cal = calOf(key);
  if (!run) return { ok: false, error: "That draft is gone. Reload the page." };
  const was = s.run?.id;
  const { [key]: _gone, ...rest } = s.parked!;
  s.parked = rest;
  leaveRun(s, cal, !!run.extra);
  openCalendar(s, cal);
  // a new id, so a tab still on the run that was open can't save over this one
  const opened: PayRun = { ...run, id: newRunId(), ...(run.id ? { old: run.id } : {}), ...(was ? { was } : {}) };
  if (run.extra) openExtra(s, opened, nextDates(s));
  else s.run = opened;
  s.view = "runs";
  s.step = 1;
  s.showIssues = false;
  s.sel = run.ids[0] ?? s.sel;
  tidyParked(s);
  bringIn(s);
  return { ok: true, notice: "" };
}

/** "Discard draft" on one put aside. */
export function discardParked(s: AppState, key: string): RunResult {
  if (!s.parked?.[key]) return { ok: false, error: "That draft is gone. Reload the page." };
  const { [key]: _gone, ...rest } = s.parked;
  s.parked = rest;
  tidyParked(s);
  return { ok: true, notice: "The draft is discarded." };
}

/**
 * Takes back an unscheduled run that has left the pay run screen: its payslips go. (An ordinary one is put right by
 * generating its pay period again.)
 */
export function undoExtra(s: AppState, id: string): RunResult {
  const row = payRunsOf(s).find((r) => r.status === "confirmed" && r.id === id && r.extra);
  if (!row) return { ok: false, error: "That pay run is gone. Reload the page." };
  if (row.open) return { ok: false, error: "It is on the pay run screen. Use Edit pay run there." };
  if (row.filed) return { ok: false, error: "It is marked as reported to the ATO. Mark it as not reported first." };
  for (const e of s.emps) {
    const slips = e.rec?.slips?.filter((x) => x.run !== id);
    if (!slips || slips.length === e.rec!.slips!.length) continue;
    e.rec = { ...e.rec, ...(slips.length ? { slips } : {}) };
    if (!slips.length) delete e.rec.slips;
  }
  for (const list of [s.stp?.ready, s.stp?.superPaid, s.books]) delete list?.[id];
  return { ok: true, notice: "The pay run is taken back." };
}

/**
 * "Revert to draft" on a confirmed pay run's page: the one that can still be opened on the pay run screen. Its
 * payslips are taken back until it is confirmed again. What the ATO has been told about stays as it was paid.
 */
export function revertRun(s: AppState, id: string): RunResult {
  const row = payRunsOf(s).find((r) => r.status === "confirmed" && r.id === id);
  if (!row) return { ok: false, error: "That pay run is gone. Reload the page." };
  if (row.filed) return { ok: false, error: "It is reported to the ATO, so it can't be changed. Pay the difference in an unscheduled pay run." };
  if (!row.open) return { ok: false, error: "Another pay run has been started since, so it can't go back to draft. Pay the difference in an unscheduled pay run." };
  // its history and payslips go by the id it has now
  if (s.run && !s.run.id) s.run.id = id;
  reopenRun(s);
  bringIn(s);
  s.view = "runs";
  return { ok: true, notice: "The pay run is back in draft." };
}

/** How many pays an employee has had: they can't be taken off file with any. */
export const slipCount = (state: AppState, id: string): number => withSlips(state).emps.find((e) => e.id === id)?.rec?.slips?.length ?? 0;
