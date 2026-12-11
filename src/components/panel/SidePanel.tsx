"use client";

import { useEffect, useRef } from "react";
import { listEmployees, money } from "@server/payroll";
import { scrollToTop, usePayroll } from "@/state/PayrollProvider";
import { clampPaneWidth, goToStep, selectedEmployee } from "@/state/transitions";
import { CalcView } from "./CalcView";
import { FlowView, onlyOpen } from "./FlowView";

/** Width below which a drag collapses the panel to its rail. */
const SNAP = 240;
const RAIL_W = 40;

const setPaneVar = (w: number) => document.documentElement.style.setProperty("--pane-w", `${w}px`);

/**
 * Docked "Calculation & flow" panel. Stays on every page, exactly as the user left it.
 * Drag the edge to resize; drag below 240px to collapse; drag or click the rail to open.
 */
export function SidePanel() {
  const { state, update, calc, tax, focusAfter } = usePayroll();
  const p = state.pane;
  const wizard = state.view === "wizard";
  const list = listEmployees(state).length ? listEmployees(state) : state.emps;
  const e = list.some((x) => x.id === state.sel) ? selectedEmployee(state) : list[0];
  const handleRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x0: number; w0: number; moved: boolean; fromRail: boolean; open: boolean } | null>(null);
  const lastWidth = useRef<number | null>(null);

  // Keep the selected employee inside the list the panel shows.
  useEffect(() => {
    if (e && e.id !== state.sel) update((d) => void (d.sel = e.id));
  }, [e, state.sel, update]);

  useEffect(() => setPaneVar(clampPaneWidth(p.w)), [p.w]);

  // Flow panel follows the current step: open it and scroll it into view when the step, employee or view changes.
  const bodyRef = useRef<HTMLDivElement>(null);
  const followKey = [state.view, state.sel, state.step, p.flow, p.open].join("|");
  useEffect(() => {
    if (!p.flow || !p.open || !wizard) return;
    const step = state.step;
    // Accordion: the current step opens and every other step closes (Next / Back included).
    const want = onlyOpen(step);
    const have = p.fopen || {};
    if (Object.keys(want).some((k) => have[k] !== want[k])) update((d) => void (d.pane.fopen = want));
    const scroll = () => {
      const pb = bodyRef.current;
      const cur = pb?.querySelector<HTMLElement>(".fl.cur");
      if (!pb || !cur) return;
      pb.scrollTop = Math.max(0, cur.getBoundingClientRect().top - pb.getBoundingClientRect().top + pb.scrollTop - 8);
    };
    requestAnimationFrame(scroll);
    document.fonts?.ready.then(() => requestAnimationFrame(scroll));
    // Run only when the follow key changes, as the artifact does.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [followKey]);

  const setOpen = (open: boolean) => update((d) => void (d.pane.open = open));

  const startDrag = (ev: React.PointerEvent, fromRail: boolean) => {
    drag.current = { x0: ev.clientX, w0: p.open ? clampPaneWidth(p.w) : RAIL_W, moved: false, fromRail, open: p.open };
    document.body.classList.add("dragging");
    handleRef.current?.classList.add("drag");

    const move = (mv: PointerEvent) => {
      const dr = drag.current;
      if (!dr) return;
      const dx = dr.x0 - mv.clientX;
      if (Math.abs(dx) > 3) dr.moved = true;
      if (!dr.moved) return;
      const w = Math.max(RAIL_W, Math.min(760, dr.w0 + dx));
      if (w < SNAP) {
        if (dr.open) {
          dr.open = false;
          setOpen(false);
        }
      } else {
        setPaneVar(w);
        if (!dr.open) {
          dr.open = true;
          setOpen(true);
        }
        lastWidth.current = w;
      }
    };
    const end = () => {
      const dr = drag.current;
      drag.current = null;
      document.body.classList.remove("dragging");
      handleRef.current?.classList.remove("drag");
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      if (!dr) return;
      if (!dr.moved && dr.fromRail) {
        setOpen(true);
        return;
      }
      if (dr.moved && dr.open && lastWidth.current) {
        const w = lastWidth.current;
        update((d) => void (d.pane.w = w));
      }
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  };

  // Escape collapses the panel (the Generate pop-up handles its own Escape first).
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === "Escape" && state.pane.open && !document.querySelector(".gen-backdrop")) {
        update((d) => void (d.pane.open = false));
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [state.pane.open, update]);

  if (!e) return null;
  const c = calc(e.id);
  const pt = tax(e.id);

  return (
    <aside className={`drawer ${p.open ? "open" : "collapsed"}`} aria-label="Calculation and flow">
      <div
        ref={handleRef}
        className="dhandle"
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize panel"
        tabIndex={0}
        onPointerDown={(ev) => startDrag(ev, false)}
        onKeyDown={(ev) => {
          if (ev.key !== "ArrowLeft" && ev.key !== "ArrowRight") return;
          ev.preventDefault();
          const w = Math.max(340, Math.min(720, (p.w || 440) + (ev.key === "ArrowLeft" ? 20 : -20)));
          update((d) => void (d.pane.w = w));
        }}
      />
      <div className="drawer-in">
        <div className="pane-head">
          <h2>{p.flow ? "Flow" : "Calculation"}</h2>
          <label className="sr" htmlFor="paneEmp">
            Employee shown in the panel
          </label>
          <select className="input input-sm" id="paneEmp" value={e.id} onChange={(ev) => update((d) => void (d.sel = ev.target.value))}>
            {list.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
          <button
            className="switch"
            type="button"
            role="switch"
            id="flowSw"
            aria-checked={p.flow}
            onClick={() => {
              update((d) => void (d.pane.flow = !d.pane.flow));
              focusAfter("flowSw");
            }}
          >
            <span className="tr" />
            Show flow
          </button>
          <button
            className="icon-btn"
            type="button"
            id="drawerClose"
            title="Collapse (Esc)"
            aria-label="Collapse panel"
            onClick={() => {
              setOpen(false);
              focusAfter(wizard ? "drawerBtn" : "railBtn");
            }}
          >
            ⟩
          </button>
        </div>
        <div className="pane-totals p4">
          <div className="g"><span>Gross pay</span><strong className="num">{money(c.gross)}</strong></div>
          <div className="s"><span>Super base</span><strong className="num">{money(pt.superBase)}</strong></div>
          <div className="t"><span>PAYG tax</span><strong className="num">{pt.ok ? money(pt.tax) : "–"}</strong></div>
          <div><span>Net pay</span><strong className="num">{pt.ok ? money(pt.net) : "–"}</strong></div>
        </div>
        <div className="pane-body" ref={bodyRef}>
          {p.flow ? (
            <FlowView
              e={e}
              c={c}
              p={pt}
              settings={state.settings}
              run={state.run}
              current={wizard ? state.step : 0}
              opened={p.fopen}
              onToggle={(n, open) => update((d) => void (d.pane.fopen = onlyOpen(open ? n : 0)))}
              onGoto={(n) => {
                update((d) => goToStep(d, n));
                scrollToTop();
              }}
            />
          ) : (
            <CalcView e={e} c={c} p={pt} settings={state.settings} />
          )}
        </div>
      </div>
      <button
        type="button"
        className="rail2"
        id="railBtn"
        aria-label="Open calculation and flow panel (drag or click)"
        onPointerDown={(ev) => startDrag(ev, true)}
        onKeyDown={(ev) => {
          if (ev.key === "Enter" || ev.key === " ") {
            ev.preventDefault();
            setOpen(true);
            focusAfter("flowSw");
          }
        }}
      >
        <span aria-hidden="true">⟨</span>
        <span className="grip" aria-hidden="true" />
        <span className="vt">Calculation &amp; flow</span>
      </button>
    </aside>
  );
}
