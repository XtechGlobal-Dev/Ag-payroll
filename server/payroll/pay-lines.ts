/**
 * What is typed on one payslip of a draft pay run beside the hours (2026-12-11, from Xero's payslip page): lines for
 * that pay alone, the pay template's lines left out of it, and dollars more or less tax. Pure. It is kept on the
 * employee while the run is open and is gone when the next run is generated; the pay template never changes.
 */
import { emptyHours } from "./award";
import { r2 } from "./format";
import type { AppState, Employee, TemplateKind, TemplateLine } from "./types";

/** Takes off what is for one pay alone. */
export function tidyTyped(e: Employee): void {
  delete e.once;
  delete e.skip;
  delete e.taxMore;
}

/** A line for this pay alone, as it starts. */
export const newLine = (id: string, kind: TemplateKind, type: string, item = ""): TemplateLine => ({ id, kind, type, calc: kind === "earn" ? "rate" : "fixed", value: 0, units: kind === "earn" ? 1 : 0, desc: "", ...(item ? { item } : {}) });

/** "Reset payslip": back to the pay template, with nothing typed. Someone with ordinary hours gets them back. */
export function resetTyped(e: Employee, expected: number | null): void {
  tidyTyped(e);
  e.hrs = { ...emptyHours(), ord: expected ?? 0 };
  e.allow = e.allow?.lh ? { lh: e.allow.lh } : {};
  e.bons = [];
  e.shown = [];
}

/** Nothing is paid on their payslip. */
export const emptyPay = (gross: number, net: number): boolean => r2(gross) <= 0 && r2(net) <= 0;

/** When someone's pay was last typed in, kept on the run. */
export function noteEdit(s: AppState, id: string, at: string): void {
  if (s.run) s.run.edited = { ...s.run.edited, [id]: at };
}
