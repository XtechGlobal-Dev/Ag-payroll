/**
 * What has been done with a confirmed pay run besides paying it: reported to the ATO, its super paid, its journal
 * entered. Pure. A reported run can't be edited or paid again (2026-12-11, as Xero: once a run is filed, what was
 * wrong is put right with an unscheduled one): what the ATO was told would no longer be what was paid.
 */
import { runConfirmed } from "./locked-run";
import { withSlips } from "./pay-runs";
import type { AppState, RunMark } from "./types";

const idOf = (s: Pick<AppState, "run" | "settings">): string => s.run?.id ?? `${s.settings.start}|${s.settings.pay}`;

/** Every confirmed run with a mark on it, for the pay run screen, which gets neither payslips nor the marks themselves. */
export function runMarksOf(s: AppState): RunMark[] {
  const { filed = {}, superPaid = {} } = s.stp ?? {};
  const books = s.books ?? {};
  const marked = new Set([filed, superPaid, books].flatMap((x) => Object.keys(x)));
  if (!marked.size) return [];
  const out = new Map<string, RunMark>();
  for (const e of withSlips(s).emps)
    for (const x of e.rec?.slips ?? []) {
      if (!marked.has(x.run)) continue;
      const m = out.get(x.run) ?? { run: x.run, start: x.start, ids: [], ...(x.extra ? { extra: true } : {}), ...(filed[x.run] ? { filed: true } : {}), ...(superPaid[x.run] ? { sup: true } : {}), ...(books[x.run] ? { books: true } : {}) };
      m.ids.push(e.id);
      out.set(x.run, m);
    }
  return [...out.values()];
}

/** The mark on the confirmed run that is on the screen. */
export const openMark = (s: AppState): RunMark | undefined => (runConfirmed(s) ? s.marks?.find((m) => m.run === idOf(s)) : undefined);

/** The reported run that paying these people for the period from `start` would replace. */
export const reportedFor = (s: Pick<AppState, "marks">, start: string, ids: readonly string[]): RunMark | undefined => s.marks?.find((m) => m.filed && !m.extra && m.start === start && m.ids.some((id) => ids.includes(id)));

/** Saving `after` over `before` would take back payslips of a run that is reported to the ATO. */
export function losesReported(before: AppState, after: AppState): boolean {
  const filed = before.stp?.filed ?? {};
  if (!Object.keys(filed).length) return false;
  const paid = (s: AppState) => new Set(withSlips(s).emps.flatMap((e) => (e.rec?.slips ?? []).filter((x) => filed[x.run]).map((x) => `${x.run} ${e.id}`)));
  const left = paid(after);
  return [...paid(before)].some((k) => !left.has(k));
}
