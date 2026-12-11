/**
 * A confirmed pay run is locked (2026-12-11, from the test round: one edit put it back to draft and took its
 * payslips back without a word). Pure.
 *
 * - It keeps its own copy of everything its figures come from (`PayRun.paid`, the "seal"), so a new pay rate or
 *   TFN, or an award rate, changes the next pay and not one that is paid.
 * - It only goes back to draft when someone asks for it ("Edit pay run", `reopenRun`). That gives it a new id, so
 *   the payslips it made are taken back, and a tab still holding it as a draft can't save over it (`isStaleRun`).
 */
import { payInputsOf } from "./pay-inputs";
import type { AppState, Employee } from "./types";

export const runConfirmed = (s: Pick<AppState, "run">): boolean => s.run?.status === "gross";
/** A pay run people can join and be changed in. */
export const runOpen = (s: Pick<AppState, "run">): boolean => s.run?.status === "draft";

export const newRunId = (): string => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

/** What a pay is worked out from. Their bank account, their record, photo and history aren't needed, so aren't kept twice. */
function copyOf(e: Employee, run?: string): Employee {
  const { bank: _bank, rec: _rec, history: _history, photo: _photo, onboarded: _onboarded, ...rest } = e;
  const copy = structuredClone(rest) as Employee;
  copy.pay = structuredClone(payInputsOf(e, run));
  return copy;
}

/** Seals a run that has just been confirmed, and takes the seal off one that is back in draft. */
export function sealRun(s: AppState): void {
  const run = s.run;
  if (!run) return;
  if (run.status !== "gross") {
    delete run.paid;
    return;
  }
  if (run.paid) return;
  const { rates, allowRates, items } = s.settings;
  run.paid = {
    emps: Object.fromEntries(s.emps.filter((e) => run.ids.includes(e.id)).map((e) => [e.id, copyOf(e, run.id)])),
    settings: structuredClone({ rates, allowRates, ...(items ? { items } : {}) }),
  };
}

/** The document as a confirmed run paid it: everyone in it, and the rates, as they were. Any other document as it is. */
export function sealedView(s: AppState): AppState {
  const paid = runConfirmed(s) ? s.run?.paid : undefined;
  if (!paid) return s;
  return {
    ...s,
    settings: { ...s.settings, ...paid.settings, items: paid.settings.items },
    emps: s.emps.map((e) => (paid.emps[e.id] ? { ...e, ...paid.emps[e.id], name: e.name } : e)),
  };
}

/** "Edit pay run": a confirmed run back to draft, everyone to be confirmed again. */
export function reopenRun(s: AppState): void {
  if (!s.run || !runConfirmed(s)) return;
  s.run.status = "draft";
  s.run.confirmed = {};
  if (s.run.id) s.run.was = s.run.redo = s.run.id;
  s.run.id = newRunId();
  delete s.run.paid;
}

/**
 * `body` came from a browser tab left open while the run moved on in another: it still has the confirmed run as a
 * draft, or the run the saved one took the place of. Saving it would undo that.
 */
export function isStaleRun(body: AppState, saved: AppState): boolean {
  if (runConfirmed(saved) && runOpen(body) && (body.run?.id ?? "") === (saved.run?.id ?? "")) return true;
  return !!saved.run?.was && body.run?.id === saved.run.was;
}

/** The seal on file is the one that counts: a browser's is only its own picture of it. */
export function keepSeal(body: AppState, saved: AppState): void {
  if (!body.run) return;
  if (runConfirmed(body) && runConfirmed(saved) && saved.run?.paid && (body.run.id ?? "") === (saved.run.id ?? "")) body.run.paid = saved.run.paid;
  else delete body.run.paid;
}
