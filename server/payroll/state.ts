import type { AppState, Bonus, Employee } from "./types";

/** Shape check for a saved pay run document (same guard the prototype used on load). */
export function isAppState(v: unknown): v is AppState {
  if (!v || typeof v !== "object") return false;
  const s = v as Partial<AppState>;
  return (
    Array.isArray(s.emps) &&
    !!s.settings &&
    typeof s.settings === "object" &&
    !!s.pane &&
    typeof s.pane === "object" &&
    (s.view === "runs" || s.view === "wizard") &&
    typeof s.step === "number"
  );
}

/** An employee as saved before allowances and bonus types existed. */
type LegacyEmployee = Employee & { bonus?: number };

/**
 * Brings a saved document up to the current shape. Documents saved before the Classic port have a single
 * `bonus` amount and no allowances: the amount becomes one performance bonus (what the artifact's `exInit`
 * does) and the allowances start empty. Employees saved before step 8 get no Medicare levy exemption ("none"). The artifact also seeds sample allowances into saved copies of its
 * demo employees; that is left out here, so a company's real data is never changed. Returns the same object.
 */
export function upgradeState(s: AppState): AppState {
  for (const e of s.emps as LegacyEmployee[]) {
    if (!e.allow || typeof e.allow !== "object") e.allow = {};
    if (!Array.isArray(e.bons)) {
      const bons: Bonus[] = [];
      if (+(e.bonus ?? 0) > 0) bons.push({ t: "perf", how: "amt", amt: +(e.bonus ?? 0), pct: 5, sales: 0, thr: 0, mon: 12 });
      e.bons = bons;
    }
    delete e.bonus;
    if (e.medicare !== "full" && e.medicare !== "half") e.medicare = "none";
  }
  return s;
}
