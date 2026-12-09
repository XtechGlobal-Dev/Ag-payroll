"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { SIDE_COOKIE } from "./nav-types";

/**
 * Loading skeletons (user request 2026-12-08): what a page shows while it loads, drawn in the real frames (side bar,
 * masthead, table, page header) with grey bars where the words and buttons will be, so nothing jumps when the page
 * arrives. Used by the `loading.tsx` files; they read nothing from the server, so they can show at once.
 */

/** One grey bar: a line of text, a button or a tile. */
function Bar({ w, h, r, blue }: { w: number | string; h?: number; r?: number; blue?: boolean }) {
  return <span className={`sk${blue ? " on-blue" : ""}`} style={{ width: w, height: h, borderRadius: r }} />;
}

const noWatch = () => () => {};
/** Whether the person keeps the side bar folded: from their cookie, so only the browser knows it here. */
const readRail = () => document.cookie.split("; ").includes(`${SIDE_COOKIE}=rail`);

/** The frame every signed-in page has: the side bar's outline (and the slim bar on small screens), then the page. */
export function ShellSkeleton({ pages = false, children }: { /** A business is open: its pages are in the side bar. */ pages?: boolean; children: ReactNode }) {
  const rail = useSyncExternalStore(noWatch, readRail, () => false);
  const link = (w: string, key: number) => (
    <span className="side-link" key={key}>
      <Bar w={18} h={18} r={5} />
      <span className="side-text">
        <Bar w={w} />
      </span>
    </span>
  );
  return (
    <div className="appframe" aria-busy="true">
      <header className="mobilebar" aria-hidden="true">
        <Bar w={40} h={40} r={10} />
        <span className="brand">
          {/* eslint-disable-next-line @next/next/no-img-element -- static brand file, already the right size */}
          <img src="/images/logo-full.png" alt="" width={83} height={32} />
        </span>
        <span className="side-app">Payroll</span>
      </header>
      <aside className={`sidenav sk-side${rail ? " rail" : ""}`} aria-hidden="true">
        <div className="side-top">
          <span className="brand">
            {/* eslint-disable-next-line @next/next/no-img-element -- static brand files, already the right size */}
            <img className="brand-full" src="/images/logo-full.png" alt="" width={94} height={36} />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="brand-mark" src="/images/logo-mark.png" alt="" width={34} height={34} />
          </span>
          <span className="grow" />
          <span className="side-tools">
            <Bar w={34} h={34} r={17} />
            <Bar w={34} h={34} r={17} />
          </span>
        </div>
        <div className="side-body">
          <p className="side-label">Payroll</p>
          {pages && <div className="side-nav">{["58px", "88px", "66px", "84px"].map(link)}</div>}
          <span className="grow" />
          <span className="sk-foot">
            <Bar w="100%" h={42} r={10} />
          </span>
        </div>
      </aside>
      <div className="appmain">
        <p className="sr" role="status">
          Loading…
        </p>
        {children}
      </div>
    </div>
  );
}

/** The businesses page (and the staff view): the table panel, its head (count, search, Cards / List) and a few rows (the list is the default view). */
export function DirectorySkeleton() {
  return (
    <main className="dir" aria-hidden="true">
      <section className="dir-table">
        <div className="dir-bar">
          <span className="dir-search">
            <Bar w="100%" h={38} r={10} />
          </span>
          <Bar w={170} h={38} r={10} />
        </div>
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div className="sk-row" key={i}>
            <Bar w={38} h={38} r={10} />
            <span className="sk-stack">
              <Bar w="min(240px,70%)" h={15} />
              <Bar w="min(130px,40%)" h={11} />
            </span>
            <Bar w={120} h={14} />
            <Bar w={110} h={24} r={8} />
            <Bar w={150} h={38} r={10} />
          </div>
        ))}
      </section>
    </main>
  );
}

/** A business's pages (home, employees, pay runs): the page header (just the business chooser), a row of figures, then a table. */
export function PageSkeleton() {
  return (
    <div aria-hidden="true">
      <div className="page-header biz">
        <div className="page-header-inner px">
          <span className="bh">
            <Bar w={32} h={32} r={16} />
            <Bar w={32} h={32} r={16} />
            <Bar w="min(420px,60vw)" h={16} />
          </span>
        </div>
      </div>
      <div className="container px flush">
        <div className="sk-tiles">
          {[0, 1, 2, 3].map((i) => (
            <div className="sk-card sk-panel" key={i}>
              <Bar w="55%" h={12} />
              <Bar w="40%" h={24} />
            </div>
          ))}
        </div>
        <div className="sk-panel">
          <div className="sk-row">
            <Bar w={160} h={18} />
          </div>
          {[0, 1, 2, 3, 4].map((i) => (
            <div className="sk-row" key={i}>
              <Bar w={34} h={34} r={17} />
              <span className="sk-stack">
                <Bar w="min(220px,60%)" h={14} />
                <Bar w="min(140px,40%)" h={11} />
              </span>
              <Bar w={90} h={14} />
              <Bar w={70} h={24} r={8} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** An employee's own page: the header, the back button and title, the summary strip, the tabs, then the Personal details card. */
export function EmployeeSkeleton() {
  const fields = (n: number) => (
    <div className="edt-fields">
      {Array.from({ length: n }, (_, i) => (
        <span className="sk-stack" key={i}>
          <Bar w={90} h={12} />
          <Bar w="100%" h={40} r={10} />
        </span>
      ))}
    </div>
  );
  return (
    <div aria-hidden="true">
      <div className="page-header biz">
        <div className="page-header-inner px">
          <span className="bh">
            <Bar w={32} h={32} r={16} />
            <Bar w={32} h={32} r={16} />
            <Bar w="min(420px,60vw)" h={16} />
          </span>
        </div>
      </div>
      <div className="container px flush">
        <div className="edt">
          <div className="edt-top">
            <Bar w={40} h={40} r={10} />
            <span className="sk-stack">
              <Bar w={170} h={12} />
              <Bar w={200} h={22} />
            </span>
          </div>
          <div className="edt-strip">
            <div className="edt-who">
              <div className="edt-pick">
                <Bar w={36} h={36} r={18} />
                <span className="sk-stack">
                  <Bar w={90} h={11} />
                  <Bar w={150} h={14} />
                </span>
              </div>
            </div>
            {[0, 1, 2].map((i) => (
              <div className="edt-fig" key={i}>
                <Bar w={32} h={32} r={8} />
                <span className="sk-stack">
                  <Bar w={84} h={11} />
                  <Bar w={70} h={14} />
                </span>
              </div>
            ))}
          </div>
          <div className="edt-tabs">
            {[52, 84, 44, 44, 100, 62, 92, 118].map((w, i) => (
              <Bar w={w} h={14} key={i} />
            ))}
          </div>
          <div className="edt-card">
            <div className="edt-card-h">
              <Bar w={150} h={18} />
            </div>
            <div className="edt-sec">
              <span className="sk-stack">
                <Bar w={130} h={15} />
                <Bar w={84} h={84} r={42} />
              </span>
              {fields(6)}
            </div>
            <div className="edt-sec">
              <Bar w={150} h={15} />
              {fields(6)}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/** The New employee page: the business header, the title, and the Personal details form with no photo. */
export function NewEmployeeSkeleton() {
  const fields = (n: number) => (
    <div className="edt-fields">
      {Array.from({ length: n }, (_, i) => (
        <span className="sk-stack" key={i}>
          <Bar w={90} h={12} />
          <Bar w="100%" h={40} r={10} />
        </span>
      ))}
    </div>
  );
  return (
    <div aria-hidden="true">
      <div className="page-header biz">
        <div className="page-header-inner px">
          <span className="bh">
            <Bar w={32} h={32} r={16} />
            <Bar w={32} h={32} r={16} />
            <Bar w="min(420px,60vw)" h={16} />
          </span>
        </div>
      </div>
      <div className="container px flush">
        <div className="edt">
          <div className="edt-top">
            <Bar w={40} h={40} r={10} />
            <span className="sk-stack">
              <Bar w={76} h={12} />
              <Bar w={170} h={22} />
            </span>
          </div>
          <div className="edt-card">
            <div className="edt-card-h">
              <Bar w={150} h={18} />
            </div>
            {[
              [130, 7],
              [150, 5],
              [140, 4],
            ].map(([w, n], i) => (
              <div className="edt-sec" key={i}>
                <Bar w={w} h={15} />
                {fields(n)}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/** The self-onboarding invite: a page of its own (no side bar): top bar, the form's panels in a column, the bar at the foot. */
export function InviteSkeleton() {
  const fields = (n: number) => (
    <div className="inv-two">
      {Array.from({ length: n }, (_, i) => (
        <span className="sk-stack" key={i}>
          <Bar w={90} h={12} />
          <Bar w="100%" h={40} r={10} />
        </span>
      ))}
    </div>
  );
  return (
    <div className="inv" aria-busy="true">
      <div className="inv-top" aria-hidden="true">
        <Bar w={38} h={38} r={10} />
        <span className="sk-stack inv-what">
          <Bar w={190} h={15} />
          <Bar w={130} h={11} />
        </span>
        <Bar w={84} h={30} />
      </div>
      <div className="inv-form" aria-hidden="true">
        <div className="inv-main">
          <span className="sk-stack">
            <Bar w="min(360px,80%)" h={24} />
            <Bar w="min(420px,95%)" h={13} />
          </span>
          <div className="inv-card">
            <Bar w={170} h={17} />
            <Bar w="100%" h={74} r={10} />
            {fields(4)}
          </div>
          <div className="inv-card">
            <Bar w={220} h={17} />
            {fields(4)}
          </div>
        </div>
        <div className="inv-foot">
          <Bar w={116} h={40} r={10} />
        </div>
      </div>
    </div>
  );
}
