"use client";

import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { Payslip } from "@server/payroll";
import { Slip, type Employer } from "./Slip";

/**
 * "Download": the browser's print window with the pages given, where "Save as PDF" keeps them. Put `node` on the
 * page and call `print`.
 */
export function usePrint(): { print: (pages: readonly ReactNode[]) => void; node: ReactNode } {
  const [pages, setPages] = useState<readonly ReactNode[] | null>(null);
  useEffect(() => {
    if (!pages) return;
    const done = () => setPages(null);
    document.body.classList.add("et-printing");
    window.addEventListener("afterprint", done);
    // a logo has to be drawn before it can be printed
    const pics = [...document.querySelectorAll<HTMLImageElement>(".et-print img")];
    let on = true;
    void Promise.all(pics.map((p) => p.decode().catch(() => undefined))).then(() => on && window.print());
    return () => {
      on = false;
      document.body.classList.remove("et-printing");
      window.removeEventListener("afterprint", done);
    };
  }, [pages]);
  return {
    print: (next) => next.length && setPages(next),
    node:
      pages &&
      createPortal(
        <div className="et-print" aria-hidden="true">
          {pages}
        </div>,
        document.body,
      ),
  };
}

/** Payslips, a page each. */
export function usePrintSlips(employer: Employer): { print: (list: readonly { s: Payslip; name: string }[]) => void; node: ReactNode } {
  const { print, node } = usePrint();
  return { print: (list) => print(list.map(({ s, name }, i) => <Slip key={i} s={s} name={name} employer={employer} />)), node };
}
