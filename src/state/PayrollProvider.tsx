"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { compute, defaultState, payg, type AppState, type Computation, type Payg } from "@server/payroll";
import { savePayrun, SignedOut } from "@/lib/api";

const SAVE_DEBOUNCE_MS = Number(process.env.NEXT_PUBLIC_SAVE_DEBOUNCE_MS) || 400;

interface PayrollContextValue {
  state: AppState;
  /** The company whose pay run this is (every save goes to this company). */
  companyId: string;
  /** View-only (super admin): data controls are disabled and nothing is saved. */
  readOnly: boolean;
  /** Apply a mutation to a copy of the state (the copy is then saved to the backend). */
  update: (fn: (draft: AppState) => void) => void;
  replace: (next: AppState) => void;
  /** Gross pay calculation for an employee, memoised per render. */
  calc: (id: string) => Computation;
  /** Step 8 for an employee: PAYG tax, super and net pay. */
  tax: (id: string) => Payg;
  /** Focus (and optionally select) an element by id after the next render. */
  focusAfter: (id: string, select?: boolean) => void;
  genOpen: boolean;
  setGenOpen: (open: boolean) => void;
  /** Short status message shown at the bottom of the screen for 3.5 s. */
  toast: string | null;
  showToast: (text: string) => void;
}

const PayrollContext = createContext<PayrollContextValue | null>(null);

export function PayrollProvider({ initialState, companyId, readOnly = false, children }: { initialState: AppState; companyId: string; readOnly?: boolean; children: ReactNode }) {
  const [state, setState] = useState<AppState>(initialState);
  const [genOpen, setGenOpen] = useState(false);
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

  // Save to the backend shortly after the last change.
  useEffect(() => {
    if (skipFirstSave.current) {
      skipFirstSave.current = false;
      return;
    }
    if (readOnly) return; // view only: moving around the screens is local, nothing is saved
    const t = setTimeout(() => {
      savePayrun(companyId, state).catch((err) => {
        // The session ended (signed out elsewhere): sign in again and come back here.
        if (err instanceof SignedOut) {
          window.location.assign(`/auth/login?returnTo=${encodeURIComponent(window.location.pathname + window.location.search)}`);
          return;
        }
        console.error(err);
      });
    }, SAVE_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [state, companyId, readOnly]);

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
    () => ({ state, companyId, readOnly, update, replace, calc, tax, focusAfter, genOpen, setGenOpen, toast, showToast }),
    [state, companyId, readOnly, update, replace, calc, tax, focusAfter, genOpen, toast, showToast],
  );

  return (
    <PayrollContext.Provider value={value}>
      {children}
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
