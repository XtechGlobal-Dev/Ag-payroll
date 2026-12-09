"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Duo } from "@/components/ui/duo-icons";

/**
 * A header button's menu. It closes on Escape (focus back to the button) and on a press outside it; when it
 * opens, the first item has the focus, and the arrow keys, Home and End move between the items.
 */
export function useMenu() {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const items = () => [...(list.current?.querySelectorAll<HTMLElement>("[role='menuitem']") ?? [])];
    items()[0]?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        button.current?.focus();
        return;
      }
      const all = items();
      if (!all.length || !["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
      e.preventDefault();
      const at = all.indexOf(document.activeElement as HTMLElement);
      const next = e.key === "Home" ? 0 : e.key === "End" ? all.length - 1 : e.key === "ArrowDown" ? (at + 1) % all.length : (at - 1 + all.length) % all.length;
      all[next]?.focus();
    };
    const onDown = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);
  return { open, setOpen, wrap, button, list };
}

/** A short message at the foot of the window that goes away by itself. */
function useToast() {
  const [toast, setToast] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const say = (msg: string) => {
    setToast(msg);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(""), 3500);
  };
  const node =
    toast &&
    createPortal(
      <div className="biz-toast" role="status">
        {toast}
      </div>,
      document.body,
    );
  return { say, node };
}

const Chevron = () => (
  <svg className="emp-chev" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M6 9l6 6 6-6" />
  </svg>
);

/**
 * "New employee" (the Employees page's header, its empty list and the Onboarding tab's "Add manually"): a link to
 * the New employee page (`/o/<id>/employees/new`; until 2026-12-09 it opened the Add employee pop-up).
 *
 * With `menu` it is the header's button with a menu, as the user's reference image (2026-12-09): three ways to add
 * someone, each with a line about it and no icons. They are the Onboarding tab's three cards: Invite to
 * self-onboard opens the invite page, Add manually opens the New employee page, and Bulk import only says it isn't
 * available yet (there is no import).
 */
export function NewEmployeeButton({
  companyId,
  label = "New employee",
  className = "bbtn primary",
  menu = false,
  plain = false,
}: {
  companyId: string;
  label?: string;
  className?: string;
  menu?: boolean;
  /** No plus sign before the label (the Onboarding tab's "Add manually"). */
  plain?: boolean;
}) {
  const pop = useMenu();
  const { say, node } = useToast();
  const newHref = `/o/${companyId}/employees/new`;

  if (!menu)
    return (
      <Link className={className} href={newHref}>
        {!plain && <Duo name="plus" size={17} stroke={2.4} />}
        {label}
      </Link>
    );

  return (
    <div className="emp-head-menu" ref={pop.wrap}>
      <button ref={pop.button} type="button" className={className} aria-haspopup="menu" aria-expanded={pop.open} onClick={() => pop.setOpen((v) => !v)}>
        {!plain && <Duo name="plus" size={17} stroke={2.4} />}
        {label}
        <Chevron />
      </button>
      {pop.open && (
        <div className="ov-menu emp-opts" role="menu" aria-label="New employee" ref={pop.list}>
          <Link className="emp-opt" role="menuitem" href={`/o/${companyId}/employees/invite`} onClick={() => pop.setOpen(false)}>
            <b>Invite to self-onboard</b>
            <small>Employees provide their payroll details</small>
          </Link>
          <Link className="emp-opt" role="menuitem" href={newHref} onClick={() => pop.setOpen(false)}>
            <b>Add manually</b>
            <small>Fill in your employee&apos;s details manually</small>
          </Link>
          <button
            type="button"
            className="emp-opt"
            role="menuitem"
            onClick={() => {
              pop.setOpen(false);
              say("Bulk import isn't available yet. Add employees one at a time with Add manually.");
            }}
          >
            <b>Bulk import</b>
            <small>Import multiple employees at once</small>
          </button>
        </div>
      )}
      {node}
    </div>
  );
}

const REPORTS = ["STP finalisation", "Payment summaries"] as const;

/**
 * "End of year reports" (the Employees page's header), with the two reports of the user's reference image
 * (2026-12-09). Payroll has neither yet, so choosing one says it isn't available; they arrive with Reporting.
 */
export function EndOfYearReports() {
  const pop = useMenu();
  const { say, node } = useToast();
  return (
    <div className="emp-head-menu" ref={pop.wrap}>
      <button ref={pop.button} type="button" className="bbtn" aria-haspopup="menu" aria-expanded={pop.open} onClick={() => pop.setOpen((v) => !v)}>
        <Duo name="draft" size={17} line />
        End of year reports
        <Chevron />
      </button>
      {pop.open && (
        <div className="ov-menu emp-opts slim" role="menu" aria-label="End of year reports" ref={pop.list}>
          {REPORTS.map((name) => (
            <button
              key={name}
              type="button"
              className="emp-opt"
              role="menuitem"
              onClick={() => {
                pop.setOpen(false);
                say(`${name} isn't available yet. It arrives with Reporting.`);
              }}
            >
              <b>{name}</b>
            </button>
          ))}
        </div>
      )}
      {node}
    </div>
  );
}
