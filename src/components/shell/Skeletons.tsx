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
      <Bar w={26} h={26} r={8} />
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
          <span className="side-app">Payroll</span>
        </div>
        <p className="side-label">Overview</p>
        <div className="side-nav">{["96px", "64px"].map(link)}</div>
        <p className="side-label">Business</p>
        <Bar w="100%" h={48} r={10} />
        {pages && <div className="side-nav">{["58px", "88px", "66px", "84px"].map(link)}</div>}
        <span className="grow" />
        <div className="side-nav">{["120px"].map(link)}</div>
        <span className="sk-foot">
          <Bar w="100%" h={48} r={10} />
        </span>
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

/** The businesses page (and the staff view): masthead, the five tabs, then the table with a few rows (the list is the default view). */
export function DirectorySkeleton() {
  return (
    <main className="dir" aria-hidden="true">
      <section className="masthead">
        <div className="masthead-bg" />
        <div className="masthead-in">
          <div className="masthead-text sk-stack">
            <Bar blue w={210} h={28} />
            <Bar blue w="min(420px,80%)" h={13} />
          </div>
          <div className="masthead-tools">
            <Bar blue w="min(360px,100%)" h={40} r={10} />
            <Bar blue w={210} h={40} r={10} />
          </div>
        </div>
        <div className="pipe sk-pipe">
          {[0, 1, 2, 3, 4].map((i) => (
            <div className="sk-row" key={i}>
              <Bar w={40} h={40} r={10} />
              <span className="sk-stack">
                <Bar w={28} h={18} />
                <Bar w="70%" h={12} />
              </span>
            </div>
          ))}
        </div>
      </section>
      <section className="dir-table">
        <div className="dir-bar">
          <Bar w={150} h={20} />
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

/** A business's pages (home, employees, pay runs): the page header, a row of figures, then a table. */
export function PageSkeleton() {
  return (
    <div aria-hidden="true">
      <div className="page-header">
        <div className="page-header-inner px">
          <div className="sk-stack">
            <Bar w={170} h={12} />
            <Bar w={240} h={26} />
            <Bar w="min(380px,80vw)" h={13} />
          </div>
          <Bar w={150} h={38} r={10} />
        </div>
      </div>
      <div className="container px">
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
