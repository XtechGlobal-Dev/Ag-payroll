/**
 * A pay run's history (2026-12-11, from Xero's "History" under a pay run): what was done with it, when and by whom,
 * and any note about it. Pure; kept by the server alone (`AppState.runLog`), by the run's id. A run gets a new id
 * when it is reverted to draft or put aside and opened again, and its history goes with it.
 */
import { logBiz } from "./history";
import { dayMonthYear } from "./overview";
import { withSlips } from "./pay-runs";
import type { AppState, RunEvent } from "./types";

export interface RunLogContext {
  /** The moment (ISO), and who. */
  now: string;
  who: string;
}
const MAX = 200;
export const RUN_NOTE_MAX = 300;

const put = (s: AppState, run: string | undefined, ev: RunEvent): void => {
  if (run) s.runLog = { ...s.runLog, [run]: [ev, ...(s.runLog?.[run] ?? [])].slice(0, MAX) };
};

/** Newest first. */
export const runLogOf = (s: Pick<AppState, "runLog">, run: string): RunEvent[] => s.runLog?.[run] ?? [];

/** One thing done with a pay run. */
export function logRun(s: AppState, run: string, ctx: RunLogContext, what: string, text = ""): void {
  put(s, run, { at: ctx.now, by: ctx.who, what, ...(text ? { text } : {}) });
}

/** The open run's history from under the ids it had before, and no history for runs that are gone. */
export function carryLog(s: AppState): void {
  if (!s.runLog) return;
  const run = s.run;
  const log = { ...s.runLog };
  for (const was of [run?.redo, run?.old]) {
    if (!run?.id || !was || was === run.id || !log[was]) continue;
    log[run.id] = [...(log[run.id] ?? []), ...log[was]].slice(0, MAX);
    delete log[was];
  }
  const alive = new Set([run?.id, ...Object.values(s.parked ?? {}).map((r) => r.id), ...withSlips(s).emps.flatMap((e) => (e.rec?.slips ?? []).map((x) => x.run))]);
  for (const id of Object.keys(log)) if (!alive.has(id)) delete log[id];
  if (Object.keys(log).length) s.runLog = log;
  else delete s.runLog;
}

/** What a save did to the run on the pay run screen: `before` is the document on file, `after` the one to be saved. */
export function logSave(before: Pick<AppState, "run" | "parked"> & Partial<Pick<AppState, "settings">>, after: AppState, ctx: RunLogContext): void {
  const run = after.run;
  carryLog(after);
  const was = before.run;
  // a draft that is nowhere any more
  if (was?.id && was.status !== "gross" && ![run, ...Object.values(after.parked ?? {})].some((r) => r && [r.id, r.old, r.redo].includes(was.id)))
    logBiz(after, ctx, { type: "Pay run", item: before.settings?.pay ? `Draft to be paid ${dayMonthYear(before.settings.pay)}` : "Draft pay run", what: "Draft deleted" });
  if (!run?.id) return;
  const same = was?.id === run.id;
  const known = same || (!!was?.id && was.id === run.redo) || Object.values(before.parked ?? {}).some((r) => r.id === run.id || r.id === run.old);
  if (!known) logRun(after, run.id, ctx, "Pay run created");
  if (run.status === "draft" && was?.status === "gross" && run.redo === was.id) logRun(after, run.id, ctx, "Reverted to draft");
  if (run.status === "gross" && !(same && was?.status === "gross")) logRun(after, run.id, ctx, "Pay run confirmed");
}

/** "Add note". */
export function noteRun(s: AppState, run: string, text: unknown, ctx: RunLogContext): { ok: true; notice: string } | { ok: false; error: string } {
  const words = typeof text === "string" ? text.trim().replace(/\s+/g, " ") : "";
  if (!words) return { ok: false, error: "Write the note first." };
  if (words.length > RUN_NOTE_MAX) return { ok: false, error: `A note can be up to ${RUN_NOTE_MAX} characters.` };
  logRun(s, run, ctx, "Note", words);
  return { ok: true, notice: "The note is added." };
}
