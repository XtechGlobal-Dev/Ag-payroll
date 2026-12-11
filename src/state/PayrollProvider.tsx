"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { compute, defaultState, payg, runConfirmed, sealedView, type AppState, type Computation, type Payg } from "@server/payroll";
import { ReportedRun, savePayrun, SignedOut, StaleRun } from "@/lib/api";

const SAVE_DEBOUNCE_MS = Number(process.env.NEXT_PUBLIC_SAVE_DEBOUNCE_MS) || 400;
/** How long until a save that failed is tried again. */
const RETRY_MS = 5000;

interface PayrollContextValue {
  /** What the screen shows: a confirmed run as it was paid (locked-run.ts), else the same as `live`. */
  state: AppState;
  /** The document itself, as `update` changes it. */
  live: AppState;
  /** The company whose pay run this is (every save goes to this company). */
  companyId: string;
  /** View-only (super admin): data controls are disabled and nothing is saved. */
  readOnly: boolean;
  /** The steps can't be typed in: view only, or the run is confirmed. */
  locked: boolean;
  /** Apply a mutation to a copy of the state (the copy is then saved to the backend). */
  update: (fn: (draft: AppState) => void) => void;
  replace: (next: AppState) => void;
  /** Gross pay calculation for an employee, memoised per render. */
  calc: (id: string) => Computation;
  /** Step 8 for an employee: PAYG tax, super and net pay. */
  tax: (id: string) => Payg;
  /** Focus (and optionally select) an element by id after the next render. */
  focusAfter: (id: string, select?: boolean) => void;
  /** Saves what is waiting now. False when it couldn't. */
  flush: () => Promise<boolean>;
  genOpen: boolean;
  setGenOpen: (open: boolean) => void;
  /** Short status message shown at the bottom of the screen for 3.5 s. */
  toast: string | null;
  showToast: (text: string) => void;
}

const PayrollContext = createContext<PayrollContextValue | null>(null);

export function PayrollProvider({ initialState, companyId, readOnly = false, generate = false, children }: { initialState: AppState; companyId: string; readOnly?: boolean; /** Opens the Generate pop-up at once ("New pay run" on All pay runs). */ generate?: boolean; children: ReactNode }) {
  const [live, setState] = useState<AppState>(initialState);
  const state = useMemo(() => sealedView(live), [live]);
  const [genOpen, setGenOpen] = useState(generate);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showToast = useCallback((text: string) => {
    setToast(text);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3500);
  }, []);
  const pendingFocus = useRef<{ id: string; select: boolean } | null>(null);
  const skipFirstSave = useRef(true);

  const update = useCallback((fn: (draft: AppState) => void) => {
    setState((prev) => {
      const draft = structuredClone(prev);
      fn(draft);
      return draft;
    });
  }, []);

  const replace = useCallback((next: AppState) => setState(next), []);

  const calcs = useMemo(() => {
    const map = new Map<string, Computation>();
    state.emps.forEach((e) => map.set(e.id, compute(e, state.settings)));
    return map;
  }, [state.emps, state.settings]);

  const calc = useCallback(
    (id: string) => calcs.get(id) ?? compute(state.emps.find((e) => e.id === id) ?? defaultState().emps[0], state.settings),
    [calcs, state.emps, state.settings],
  );

  const taxes = useMemo(() => {
    const map = new Map<string, Payg>();
    state.emps.forEach((e) => map.set(e.id, payg(e, calc(e.id), state.settings)));
    return map;
  }, [state.emps, state.settings, calc]);

  const tax = useCallback(
    (id: string) => taxes.get(id) ?? payg(state.emps.find((e) => e.id === id) ?? defaultState().emps[0], calc(id), state.settings),
    [taxes, state.emps, state.settings, calc],
  );

  const focusAfter = useCallback((id: string, select = false) => {
    pendingFocus.current = { id, select };
  }, []);

  // ---- saving: shortly after the last change, one at a time, and again until it works
  const [trouble, setTrouble] = useState<"" | "failed" | "stale" | "reported">("");
  /** Changed since the last save that worked. */
  const waiting = useRef<AppState | null>(null);
  const sending = useRef(false);
  const stuck = useRef(false);
  const retry = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const save = useCallback(() => {
    clearTimeout(retry.current);
    const doc = waiting.current;
    if (!doc || sending.current || stuck.current) return;
    sending.current = true;
    savePayrun(companyId, doc)
      .then(
        () => {
          if (waiting.current === doc) waiting.current = null;
          setTrouble("");
          return true;
        },
        (err) => {
          // The session ended (signed out elsewhere): sign in again and come back here.
          if (err instanceof SignedOut) {
            stuck.current = true;
            waiting.current = null;
            window.location.assign(`/auth/login?returnTo=${encodeURIComponent(window.location.pathname + window.location.search)}`);
          } else if (err instanceof StaleRun || err instanceof ReportedRun) {
            stuck.current = true;
            setTrouble(err instanceof StaleRun ? "stale" : "reported");
          } else {
            console.error(err);
            setTrouble("failed");
            retry.current = setTimeout(() => saveNow.current(), RETRY_MS);
          }
          return false;
        },
      )
      .then((ok) => {
        sending.current = false;
        // something changed while this one was on its way
        if (ok && waiting.current) saveNow.current();
      });
  }, [companyId]);
  const saveNow = useRef(save);
  useEffect(() => {
    saveNow.current = save;
  }, [save]);

  const flush = useCallback(async () => {
    // the change that led here is put in line once React has drawn it
    for (let i = 0; i < 100; i++) {
      await new Promise((r) => setTimeout(r, 80));
      if (!waiting.current) return true;
      if (stuck.current) return false;
      saveNow.current();
    }
    return false;
  }, []);

  // leaving the screen within that moment still saves the last change
  useEffect(
    () => () => {
      clearTimeout(retry.current);
      if (waiting.current && !stuck.current) savePayrun(companyId, waiting.current).catch(console.error);
    },
    [companyId],
  );

  useEffect(() => {
    if (skipFirstSave.current) {
      skipFirstSave.current = false;
      return;
    }
    if (readOnly) return; // view only: moving around the screens is local, nothing is saved
    waiting.current = live;
    const t = setTimeout(save, SAVE_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [live, readOnly, save]);

  // a change that couldn't be saved: try as soon as the connection is back, and ask before the tab closes
  useEffect(() => {
    if (trouble !== "failed") return;
    const onLeave = (ev: BeforeUnloadEvent) => waiting.current && ev.preventDefault();
    window.addEventListener("online", save);
    window.addEventListener("beforeunload", onLeave);
    return () => {
      window.removeEventListener("online", save);
      window.removeEventListener("beforeunload", onLeave);
    };
  }, [trouble, save]);

  // Run any focus request once the DOM has the new element.
  useEffect(() => {
    const p = pendingFocus.current;
    if (!p) return;
    const el = document.getElementById(p.id) as HTMLInputElement | null;
    if (!el) return;
    pendingFocus.current = null;
    el.focus();
    if (p.select && typeof el.select === "function") el.select();
  });

  const value = useMemo<PayrollContextValue>(
    () => ({ state, live, companyId, readOnly, locked: readOnly || runConfirmed(live), update, replace, calc, tax, focusAfter, flush, genOpen, setGenOpen, toast, showToast }),
    [state, live, companyId, readOnly, update, replace, calc, tax, focusAfter, flush, genOpen, toast, showToast],
  );

  return (
    <PayrollContext.Provider value={value}>
      {children}
      {trouble && (
        <div className="save-bar" role="alert">
          {trouble === "stale" ? "This pay run was changed in another tab, so your last change here wasn't saved." : trouble === "reported" ? "That pay run is reported to the ATO, so your last change here wasn't saved." : "Your last change isn't saved yet. Check your connection: Payroll keeps trying."}
          <button type="button" className="btn btn-sm" onClick={trouble === "failed" ? save : () => window.location.reload()}>
            {trouble === "failed" ? "Try now" : "Reload"}
          </button>
        </div>
      )}
      <div id="toastMsg" role="status" hidden={!toast}>
        {toast}
      </div>
    </PayrollContext.Provider>
  );
}

export function usePayroll(): PayrollContextValue {
  const ctx = useContext(PayrollContext);
  if (!ctx) throw new Error("usePayroll must be used inside <PayrollProvider>.");
  return ctx;
}

export const scrollToTop = () => window.scrollTo(0, 0);
