import type { AppState } from "./types";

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
