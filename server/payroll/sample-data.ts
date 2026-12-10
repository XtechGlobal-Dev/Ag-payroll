import { DEFAULT_RATES, emptyHours } from "./award";
import type { AppState, Employee } from "./types";

const clone = <T,>(o: T): T => JSON.parse(JSON.stringify(o)) as T;

/** Fictional demo employees. 123 456 782 is a common test TFN. Allowances and bonuses are the Classic artifact's seeds. */
export const SAMPLE_EMPLOYEES: readonly Employee[] = [
  { id: "E001", name: "Mia Chen", title: "Sales assistant", type: "ft", cls: "Retail Employee Level 2", basis: "salary", salary: 63232, hourly: 0, hpw: 38, loadOn: true, loadPct: 17.5, allow: { fa: 2, meal: 1, laundry: 10, car: 50 }, bons: [{ t: "perf", how: "amt", amt: 300, pct: 5, sales: 0, thr: 0, mon: 12 }], tfn: "123456782", resident: true, tft: true, help: false, medicare: "none", fund: "Sample Super Fund", member: "88001234", shown: [], hrs: { ...emptyHours(), ord: 52, sat: 8, al: 8, pl: 8, ot1: 3, ot2: 1 } },
  { id: "E002", name: "Leo Park", title: "Store assistant", type: "pt", cls: "Retail Employee Level 1", basis: "hourly", salary: 0, hourly: 33, hpw: 20, loadOn: true, loadPct: 17.5, allow: {}, bons: [{ t: "comm", how: "comm", amt: 0, pct: 5, sales: 28000, thr: 20000, mon: 12 }], tfn: "876543210", resident: true, tft: true, help: true, medicare: "none", fund: "Sample Super Fund", member: "88004417", shown: [], hrs: { ...emptyHours(), ord: 20, eve: 4, sun: 8, phnw: 8 } },
  { id: "E003", name: "Zara Ali", title: "Casual retail assistant", type: "cas", cls: "Retail Employee Level 1", basis: "hourly", salary: 0, hourly: 30, hpw: 0, loadOn: false, loadPct: 17.5, allow: {}, bons: [], tfn: "", resident: true, tft: false, help: false, medicare: "none", fund: "", member: "", shown: [], hrs: { ...emptyHours(), ord: 20, sat: 8, sun: 6 } },
  { id: "E004", name: "Priya Shah", title: "Visual merchandiser", type: "ft", cls: "Retail Employee Level 3", basis: "hourly", salary: 0, hourly: 30, hpw: 38, loadOn: true, loadPct: 17.5, allow: { lh: 1 }, bons: [], tfn: "123456789", resident: true, tft: true, help: false, medicare: "none", fund: "Sample Super Fund", member: "88007720", shown: [], hrs: { ...emptyHours(), ord: 60, lsl: 8, ul: 8 } },
];

export const defaultState = (): AppState => ({
  settings: { freq: "fortnightly", start: "2026-11-16", pay: "2026-12-02", rates: clone(DEFAULT_RATES) },
  emps: clone(SAMPLE_EMPLOYEES) as Employee[],
  sel: "E001",
  view: "runs",
  run: null,
  step: 1,
  showIssues: false,
  pane: { open: false, flow: true, w: 440 },
});

/**
 * What a company starts with before anything is saved: the same settings, no employees (Payroll, user decision
 * 2026-12-01). The company or its CA adds employees; "Reset sample data" still loads the demo employees.
 */
export const emptyState = (): AppState => ({ ...defaultState(), emps: [], sel: "" });

/** The number in an employee ID ("E007" is 7); 0 when the ID isn't one of ours. */
export function employeeNumber(id: string): number {
  const m = /^E(\d{1,9})$/.exec(id);
  return m ? +m[1] : 0;
}

/**
 * A blank full-time employee with the next ID (E005, E006…): one past the highest on file and past `after`, the
 * highest number ever deleted (`AppState.empSeq`), so an ID is never used twice.
 */
export function newEmployee(existing: readonly Employee[], after = 0): Employee {
  let n = Math.max(existing.length, after > 0 ? Math.floor(after) : 0, ...existing.map((e) => employeeNumber(e.id))) + 1;
  let id: string;
  do {
    id = "E" + String(n++).padStart(3, "0");
  } while (existing.some((e) => e.id === id));
  return { id, name: "New employee", title: "", type: "ft", cls: "Retail Employee Level 1", basis: "hourly", salary: 0, hourly: 28, hpw: 38, loadOn: true, loadPct: 17.5, allow: {}, bons: [], tfn: "", resident: true, tft: true, help: false, medicare: "none", fund: "", member: "", shown: ["ord"], inc: true, hrs: emptyHours() };
}
