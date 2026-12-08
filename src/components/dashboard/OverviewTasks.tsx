"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AddEmployeeDialog, useAddEmployeeForm } from "@/components/employees/AddEmployeeDialog";
import { Duo } from "@/components/ui/duo-icons";

/**
 * The Overview masthead's "New task" button and menu (the design's task menu). Only the tasks the app can do are
 * listed: the pay run (new, or the open one) and Add employee, which opens the same dialog as the Employees page.
 * The design's leave request and timesheet tasks wait for those features.
 */
export function OverviewTasks({ companyId, payRunsHref, hasRun }: { companyId: string; payRunsHref: string; hasRun: boolean }) {
  const [menu, setMenu] = useState(false);
  const [toast, setToast] = useState("");
  const { open, setOpen, state, action } = useAddEmployeeForm();
  const wrap = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  // the menu closes on Escape (focus back to the button) and on a click outside it
  useEffect(() => {
    if (!menu) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMenu(false);
        button.current?.focus();
      }
    };
    const onDown = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setMenu(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [menu]);

  // the dialog closes itself on success; say so for a few seconds
  useEffect(() => {
    if (!state.notice) return;
    setToast(state.notice);
    const t = setTimeout(() => setToast(""), 3500);
    return () => clearTimeout(t);
  }, [state]);

  return (
    <div className="ov-tasks" ref={wrap}>
      <button ref={button} type="button" className="ov-task-btn" aria-expanded={menu} aria-haspopup="true" onClick={() => setMenu((v) => !v)}>
        <Duo name="plus" size={17} stroke={2.4} />
        New task
      </button>
      {menu && (
        <div className="ov-menu">
          <Link href={payRunsHref} className="ov-menu-item" onClick={() => setMenu(false)}>
            <Duo name="note" size={19} />
            {hasRun ? "Open the pay run" : "New pay run"}
          </Link>
          <button
            type="button"
            className="ov-menu-item"
            onClick={() => {
              setMenu(false);
              setOpen(true);
            }}
          >
            <Duo name="useradd" size={19} />
            Add employee
          </button>
        </div>
      )}
      {/* on the page's top layer: inside the masthead's layer the side bar would sit over the dialog's backdrop */}
      {open && createPortal(<AddEmployeeDialog companyId={companyId} state={state} action={action} hasRun={hasRun} onClose={() => setOpen(false)} />, document.body)}
      <div role="status" className="ov-toast-wrap">
        {toast && <div className="ov-toast">{toast}</div>}
      </div>
    </div>
  );
}
