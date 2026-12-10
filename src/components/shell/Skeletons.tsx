"use client";

import { usePathname } from "next/navigation";
import { useSyncExternalStore, type ReactNode } from "react";
import { SIDE_COOKIE } from "./nav-types";
import { SideGlide, sideMemo } from "./SideGlide";
import { SIDE_ADMIN, SIDE_SOON, SideIcon, sidePages, type SideItem } from "./SideNav";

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
/** Whether the side bar just left had the staff's Admin row (only known once a page has been open in this tab). */
const readStaff = () => sideMemo.staff;

/**
 * The frame every signed-in page has: the side bar's outline (and the slim bar on small screens), then the page.
 * On a business's pages the side bar's menu is the real one, not bars (2026-12-09): its rows are known from the
 * address alone, so the menu stays still while a page loads and the highlight slides to the page being opened
 * (`SideGlide`). The rows are not links here; the whole outline is hidden from screen readers.
 */
export function ShellSkeleton({ pages = false, children }: { /** A business is open: its pages are in the side bar. */ pages?: boolean; children: ReactNode }) {
  const rail = useSyncExternalStore(noWatch, readRail, () => false);
  const staff = useSyncExternalStore(noWatch, readStaff, () => false);
  const path = usePathname() ?? "";
  const base = /^[/]o[/][^/]+/.exec(path)?.[0] ?? null;
  const rows = base ? sidePages(base) : [];
  // the row of the page being opened, by its address (the longest match: a business's Overview is its base address)
  const active = path.startsWith(SIDE_ADMIN.href) ? SIDE_ADMIN.href : (rows.slice(1).find((r) => path.startsWith(r.href))?.href ?? base ?? "");
  const row = (item: SideItem) => (
    <span className={`side-link${item.href === active ? " active" : ""}`} key={item.href}>
      <SideIcon name={item.icon} />
      <span className="side-text">{item.label}</span>
      {item.tag && <em>{item.tag}</em>}
    </span>
  );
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
          {staff && (
            <>
              <p className="side-label">Overview</p>
              <div className="side-nav">{row(SIDE_ADMIN)}</div>
            </>
          )}
          <p className="side-label">Payroll</p>
          {pages &&
            (rows.length ? (
              <div className="side-nav">
                {rows.map(row)}
                <span className="side-link soon">
                  <SideIcon name={SIDE_SOON.icon} />
                  <span className="side-text">{SIDE_SOON.label}</span>
                  <em>Soon</em>
                </span>
              </div>
            ) : (
              <div className="side-nav">{["58px", "88px", "66px", "84px"].map(link)}</div>
            ))}
          <span className="grow" />
          <span className="sk-foot">
            <Bar w="100%" h={42} r={10} />
          </span>
          <SideGlide at={active} rail={rail} />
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
          <div className="edt-hero">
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
          <div className="edt-card">
            <div className="edt-top">
              <Bar w={40} h={40} r={10} />
              <span className="sk-stack">
                <Bar w={76} h={12} />
                <Bar w={170} h={22} />
              </span>
            </div>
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

/** An invite's Review: the business header, the title, the card about the person, the groups' cards and the foot bar. */
export function ReviewSkeleton() {
  const card = (w: number, rows: number) => (
    <div className="edt-card rvw2-card">
      <div className="rvw2-card-h">
        <Bar w={38} h={38} r={10} />
        <span className="sk-stack">
          <Bar w={w} h={15} />
          <Bar w={w + 110} h={11} />
        </span>
      </div>
      <div className="rvw2-sec">
        <dl>
          {Array.from({ length: rows }, (_, i) => (
            <span className="sk-stack" key={i}>
              <Bar w={90} h={11} />
              <Bar w={i % 2 ? "48%" : "62%"} h={15} />
            </span>
          ))}
        </dl>
      </div>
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
        <div className="rvw rvw2">
          <div className="inv2-head">
            <Bar w={40} h={40} r={10} />
            <span className="sk-stack">
              <Bar w={150} h={12} />
              <Bar w="min(400px,60vw)" h={24} />
            </span>
          </div>
          <div className="rvw2-cols">
            <div className="rvw2-main">
              <div className="edt-card rvw2-hero">
                <Bar w={50} h={50} r={13} />
                <span className="sk-stack rvw2-who">
                  <Bar w={170} h={18} />
                  <Bar w="min(460px,90%)" h={12} />
                  <Bar w="min(330px,70%)" h={22} r={11} />
                </span>
                <Bar w={130} h={28} r={14} />
              </div>
              {card(170, 6)}
              {card(130, 6)}
            </div>
            <div className="edt-card rvw2-next">
              <span className="sk-stack">
                <Bar w={110} h={16} />
                <Bar w="100%" h={11} />
                <Bar w="70%" h={11} />
                <Bar w="80%" h={13} />
                <Bar w="100%" h={40} r={10} />
                <Bar w="100%" h={40} r={10} />
                <Bar w="60%" h={13} />
                <Bar w="100%" h={120} r={10} />
              </span>
            </div>
          </div>
          <div className="edt-card rvw-foot">
            <p />
            <Bar w={130} h={16} />
            <Bar w={150} h={40} r={10} />
          </div>
        </div>
      </div>
    </div>
  );
}

/** The Update page (the invite's layout): the business header, the title, the two cards, the summary card and the foot bar. */
export function UpdateSkeleton() {
  const field = (
    <span className="sk-stack">
      <Bar w={90} h={12} />
      <Bar w="100%" h={40} r={10} />
    </span>
  );
  const cardHead = (w: number) => (
    <div className="inv2-card-h">
      <Bar w={38} h={38} r={10} />
      <span className="sk-stack">
        <Bar w={w} h={15} />
        <Bar w={w + 80} h={11} />
      </span>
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
        <div className="inv2 upd2">
          <div className="inv2-head">
            <Bar w={40} h={40} r={10} />
            <span className="sk-stack">
              <Bar w={190} h={12} />
              <Bar w="min(300px,60vw)" h={24} />
              <Bar w="min(420px,55vw)" h={13} />
            </span>
          </div>
          <div className="inv2-cols">
            <div className="inv2-main">
              <div className="edt-card inv2-card">
                {cardHead(150)}
                <div className="inv2-choices">
                  <Bar w="100%" h={66} r={12} />
                  <Bar w="100%" h={66} r={12} />
                </div>
                <div className="inv2-income">{field}</div>
              </div>
              <div className="edt-card inv2-card">
                {cardHead(90)}
                <div className="inv2-choices">
                  {field}
                  {field}
                </div>
                <div className="inv2-income">{field}</div>
              </div>
            </div>
            <div className="edt-card inv2-how">
              <span className="sk-stack">
                <Bar w="70%" h={15} />
                <Bar w="100%" h={11} />
                <Bar w="60%" h={11} />
              </span>
              <div className="inv2-frame">
                <Bar w="100%" h={290} r={10} />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Import employees: the business header, the title card with the three steps, and the upload card's two panels. */
export function ImportSkeleton() {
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
        <div className="edt imp">
          <div className="edt-hero imp-head">
            <div className="edt-top">
              <Bar w={40} h={40} r={10} />
              <span className="sk-stack">
                <Bar w={170} h={12} />
                <Bar w={200} h={22} />
              </span>
            </div>
            <span className="imp-steps">
              <Bar w="min(420px,70vw)" h={30} r={15} />
            </span>
          </div>
          <div className="edt-card imp-card">
            <div className="imp-intro">
              <span className="sk-stack">
                <Bar w={210} h={18} />
                <Bar w={280} h={12} />
              </span>
            </div>
            <div className="imp-up">
              <Bar w="100%" h={330} r={14} />
              <Bar w="100%" h={330} r={14} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Update pay rates: the business header, the title with the steps pill, the awards beside three cards, the foot bar. */
export function PayRatesSkeleton() {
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
        <div className="prt">
          <div className="inv2-head prt-head">
            <Bar w={40} h={40} r={10} />
            <span className="sk-stack edt-top-text">
              <Bar w={170} h={12} />
              <Bar w={230} h={24} />
            </span>
            <Bar w="min(390px,100%)" h={42} r={12} />
          </div>
          <div className="prt-cols">
            <div className="edt-card prt-find">
              <div className="prt-find-h">
                <Bar w={38} h={38} r={10} />
                <span className="sk-stack">
                  <Bar w={160} h={17} />
                  <Bar w="min(620px,60vw)" h={12} />
                </span>
              </div>
              <div className="dir-search edt-find prt-search">
                <Bar w="100%" h={42} r={12} />
              </div>
              <div className="prt-letters">
                <Bar w="min(620px,100%)" h={28} r={8} />
              </div>
              <div className="prt-count">
                <Bar w={90} h={13} />
              </div>
              <div className="prt-list">
                {[0, 1, 2, 3, 4, 5, 6].map((i) => (
                  <div key={i} className="prt-award">
                    <Bar w={34} h={34} r={9} />
                    <span className="prt-award-text">
                      <Bar w={`min(${240 + (i % 3) * 70}px,50vw)`} h={13} />
                      <Bar w={70} h={11} />
                    </span>
                    <Bar w={98} h={32} r={16} />
                  </div>
                ))}
              </div>
            </div>
            <div className="prt-side">
              {[150, 110, 96].map((h) => (
                <div key={h} className="edt-card prt-info">
                  <span className="sk-stack">
                    <Bar w={180} h={14} />
                    <Bar w="100%" h={h - 60} r={10} />
                  </span>
                </div>
              ))}
            </div>
          </div>
          <div className="edt-card prt-foot">
            <span className="prt-for">
              <Bar w={34} h={34} r={9} />
              <span className="sk-stack">
                <Bar w={120} h={11} />
                <Bar w={150} h={13} />
              </span>
            </span>
            <Bar w={84} h={40} r={10} />
            <Bar w={104} h={40} r={10} />
          </div>
        </div>
      </div>
    </div>
  );
}

/** The self-onboarding invite: the business header, then one card with the title and the form's sections. */
export function InviteSkeleton() {
  const fields = (n: number) =>
    Array.from({ length: n }, (_, i) => (
      <span className="sk-stack" key={i}>
        <Bar w={90} h={12} />
        <Bar w="100%" h={40} r={10} />
      </span>
    ));
  const cardHead = (w: number) => (
    <div className="inv2-card-h">
      <Bar w={38} h={38} r={10} />
      <span className="sk-stack">
        <Bar w={w} h={15} />
        <Bar w={w + 60} h={11} />
      </span>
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
        <div className="inv2">
          <div className="inv2-head">
            <Bar w={40} h={40} r={10} />
            <span className="sk-stack">
              <Bar w={150} h={12} />
              <Bar w="min(380px,60vw)" h={24} />
              <Bar w="min(330px,50vw)" h={13} />
            </span>
          </div>
          <div className="inv2-cols">
            <div className="inv2-main">
              <div className="edt-card inv2-card">
                {cardHead(140)}
                <div className="inv2-choices">
                  <Bar w="100%" h={66} r={12} />
                  <Bar w="100%" h={66} r={12} />
                </div>
                <div className="inv2-income">{fields(1)}</div>
                <div className="inv2-grid">{fields(4)}</div>
              </div>
              <div className="edt-card inv2-card">
                {cardHead(190)}
                <div className="inv2-grid first">{fields(4)}</div>
              </div>
            </div>
            <div className="edt-card inv2-how">
              <span className="sk-stack">
                <Bar w="80%" h={15} />
                <Bar w="100%" h={11} />
                <Bar w="92%" h={11} />
                <Bar w="60%" h={11} />
              </span>
              <div className="inv2-frame">
                <Bar w="100%" h={300} r={10} />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/** An invited person's own page (`/onboard/…`): the top bar, the greeting, the steps and the first step's fields. */
export function OnboardSkeleton() {
  return (
    <div className="ob" aria-busy="true">
      <div className="ob-top" aria-hidden="true">
        <Bar w={84} h={30} />
        <span className="sk-stack ob-what">
          <Bar w={170} h={15} />
          <Bar w={120} h={11} />
        </span>
      </div>
      <p className="sr" role="status">
        Loading…
      </p>
      <div className="ob-main" aria-hidden="true">
        <div className="ob-col">
          <span className="sk-stack" style={{ paddingTop: 6 }}>
            <Bar w="min(300px,75%)" h={30} />
            <Bar w="min(480px,95%)" h={14} />
          </span>
          <div className="ob-card ob-overview" style={{ marginTop: 30 }}>
            <span className="sk-stack">
              <Bar w={110} h={17} />
              <Bar w={100} h={12} />
            </span>
            {Array.from({ length: 5 }, (_, i) => (
              <span className="sk-row" key={i} style={{ gap: 14, minHeight: 64, marginTop: i ? 6 : 14, padding: "0 10px", borderTop: 0 }}>
                <Bar w={38} h={38} r={9} />
                <span className="sk-stack">
                  <Bar w={150} h={14} />
                  <Bar w="min(280px,60vw)" h={11} />
                </span>
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
