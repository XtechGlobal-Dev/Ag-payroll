"use client";

import { usePathname } from "next/navigation";
import { useSyncExternalStore, type ReactNode } from "react";
import { SIDE_COOKIE } from "./nav-types";
import { BizHeader, rowFor, useShell } from "./ShellFrame";
import { groupStart, SideGlide, sideMemo } from "./SideGlide";
import { SIDE_ADMIN, SideGroup, SideIcon, sidePages, inItem, type SideItem } from "./SideNav";

/**
 * Loading skeletons (user request 2026-12-08): what a page shows while it loads, drawn in the real frames with grey
 * bars where the words and buttons will be, so nothing jumps when the page arrives. Used by the `loading.tsx` files;
 * they read nothing from the server, so they can show at once. Moving between a business's pages, the side bar and the
 * header are the real ones, which stay (`ShellFrame`); `ShellSkeleton` is only for opening Payroll, or another business.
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
  const active = path.startsWith(SIDE_ADMIN.href) ? SIDE_ADMIN.href : base ? rowFor(path, base) : "";
  const inGroup = rows.find((r) => r.pages && inItem(r, active))?.group ?? "";
  const open = useSyncExternalStore(
    noWatch,
    () => groupStart(inGroup),
    () => inGroup,
  );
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
                {rows.map((item) => (item.pages ? <SideGroup key={item.href} item={item} active={active} open={open === item.group} still /> : row(item)))}
              </div>
            ) : (
              <div className="side-nav">{["58px", "88px", "66px", "84px"].map(link)}</div>
            ))}
          <span className="grow" />
          <span className="sk-foot">
            <Bar w="100%" h={42} r={10} />
          </span>
          <SideGlide at={active} rail={rail} open={open} />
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

/**
 * A business page's header: the real one, since the business's frame is already there (`ShellFrame`), so it doesn't
 * change while a page loads. Grey bars only while Payroll itself opens. `actions` is where the page has buttons.
 */
function Head({ actions }: { actions?: ReactNode }) {
  const shell = useShell();
  if (shell) return <BizHeader actions={shell.canEdit ? actions : <span className="badge badge-amber">View only</span>} />;
  return (
    <div className="page-header biz" aria-hidden="true">
      <div className="page-header-inner px">
        <span className="bh">
          <Bar w={32} h={32} r={16} />
          <Bar w={32} h={32} r={16} />
          <Bar w="min(420px,60vw)" h={16} />
        </span>
      </div>
    </div>
  );
}

const times = <T,>(n: number, f: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => f(i));

/** The Overview: the masthead with its four figures, the pay runs, leave and timesheets cards, and the calendar. */
function OverviewSkeleton() {
  const cardHead = (w: number) => (
    <div className="ov-head">
      <Bar w={w} h={16} />
    </div>
  );
  const rows = (
    <div className="sk-people">
      {times(4, (i) => (
        <div className="sk-row" key={i}>
          <Bar w={32} h={32} r={16} />
          <span className="sk-stack">
            <Bar w="min(130px,60%)" h={13} />
            <Bar w="min(170px,80%)" h={11} />
          </span>
        </div>
      ))}
    </div>
  );
  return (
    <>
      <Head />
      <div className="container px flush" aria-hidden="true">
        <div className="ov">
          <section className="ov-mast">
            <div className="ov-mast-bg" />
            <div className="ov-mast-in">
              <div className="ov-mast-text sk-stack" style={{ minHeight: 47 }}>
                <Bar w={128} h={22} blue />
                <Bar w="min(300px,80%)" h={14} blue />
              </div>
              <Bar w={119} h={40} r={10} blue />
            </div>
            <div className="ov-kpis">
              {times(4, (i) => (
                <div className="ov-kpi" key={i} style={{ minHeight: 72 }}>
                  <Bar w={42} h={42} r={12} />
                  <div className="ov-kpi-text sk-stack">
                    <Bar w={130} h={13} />
                    <Bar w={90} h={18} />
                  </div>
                </div>
              ))}
            </div>
          </section>
          <div className="ov-body">
            <div className="ov-main">
              <section className="ov-card" style={{ minHeight: 158 }}>
                {cardHead(100)}
                <div className="ov-run">
                  <div className="ov-run-row ov-run-head" style={{ minHeight: 32 }} />
                  <div className="ov-run-row" style={{ minHeight: 58 }}>
                    <Bar w="80%" h={13} />
                    <Bar w="70%" h={13} />
                    <Bar w="70%" h={13} />
                    <Bar w="70%" h={13} />
                    <Bar w={96} h={34} r={10} />
                  </div>
                </div>
              </section>
              <div className="ov-pair" style={{ minHeight: 321 }}>
                <section className="ov-card ov-col">
                  {cardHead(70)}
                  {rows}
                </section>
                <section className="ov-card ov-col">
                  {cardHead(110)}
                  {rows}
                </section>
              </div>
            </div>
            <section className="ov-card ov-cal sk-stack" style={{ alignContent: "start", gap: 22 }}>
              <Bar w={190} h={18} />
              <Bar w="100%" h={248} r={10} />
              <Bar w="80%" h={13} />
            </section>
          </div>
        </div>
      </div>
    </>
  );
}

/** The panel Employees, Leave, Timesheets and Payroll settings are drawn in: its head, then what is under it. */
function PanelOutline({ title, bar, actions, className = "", children }: { title: string; bar: ReactNode; actions?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <>
      <Head actions={actions} />
      <div className="container px flush" aria-hidden="true">
        <div className={`emps${className}`}>
          <section className="emp-panel">
            <div className="emp-bar">
              <h2>{title}</h2>
              {bar}
            </div>
            {children}
          </section>
        </div>
      </div>
    </>
  );
}
const FIND = (
  <span className="dir-search emp-find">
    <Bar w="100%" h={38} r={10} />
  </span>
);
const pills = (widths: number[]) => (
  <div className="lv-chips">
    {widths.map((w, i) => (
      <Bar key={i} w={w} h={36} r={10} />
    ))}
  </div>
);
const filters = (widths: number[]) => (
  <div className="lt-filters">
    {widths.map((w, i) => (
      <Bar key={i} w={w} h={38} r={10} />
    ))}
  </div>
);
/** The rows of requests or timesheets. */
const entries = (n: number) => (
  <div className="lt-body">
    <div className="sk-entries">
      {times(n, (i) => (
        <div className="sk-row" key={i}>
          <Bar w={50} h={52} r={11} />
          <span className="sk-stack">
            <Bar w="min(220px,60%)" h={14} />
            <Bar w="min(160px,40%)" h={11} />
          </span>
          <Bar w={70} h={28} r={10} />
        </div>
      ))}
    </div>
  </div>
);

/** The Employees page: the panel's head with the tabs, the search and the buttons, then the list. */
function EmployeesSkeleton() {
  return (
    <PanelOutline
      title="All employees"
      actions={
        <>
          <Bar w={160} h={38} r={10} />
          <Bar w={150} h={38} r={10} />
        </>
      }
      bar={
        <>
          <Bar w={264} h={40} r={10} />
          {FIND}
          <Bar w={158} h={38} r={10} />
          <Bar w={141} h={38} r={10} />
        </>
      }
    >
      <div className="sk-th" />
      {times(10, (i) => (
        <div className="sk-row sk-tr" key={i}>
          <Bar w={17} h={17} r={4} />
          <Bar w={32} h={32} r={16} />
          <span className="sk-stack">
            <Bar w="min(170px,60%)" h={14} />
          </span>
          <Bar w={180} h={13} />
          <Bar w={90} h={13} />
          <Bar w={80} h={26} r={8} />
        </div>
      ))}
    </PanelOutline>
  );
}

const readTip = () => localStorage.getItem("agp-leave-tip") === "1";
function LeaveSkeleton() {
  const tipShut = useSyncExternalStore(noWatch, readTip, () => true);
  return (
    <PanelOutline
      title="Leave"
      className=" lt"
      bar={
        <>
          <Bar w={168} h={40} r={10} />
          {FIND}
          <Bar w={159} h={38} r={10} />
        </>
      }
    >
      {!tipShut && <div className="lt-tip" style={{ minHeight: 73 }} />}
      <div className="lt-tools">
        {pills([79, 118, 125, 136])}
        {filters([220, 322, 158])}
      </div>
      {entries(5)}
    </PanelOutline>
  );
}

function SheetsSkeleton() {
  return (
    <>
      <Head />
      <div className="container px flush" aria-hidden="true">
        <div className="emps lt tsl">
          <div className="tsl-head">
            <div>
              <h2>Timesheets</h2>
              <p>Check and approve hours before each pay run.</p>
            </div>
            <Bar w={184} h={42} r={10} />
          </div>
          <section className="emp-panel">
            <div className="tsl-tools">
              <div className="lv-chips">
                {[78, 177, 92, 124, 117, 131, 107].map((w) => (
                  <Bar key={w} w={w} h={38} r={19} />
                ))}
              </div>
              <div className="tsl-find">
                <span className="dir-search emp-find">
                  <Bar w="100%" h={42} r={10} />
                </span>
                <Bar w={344} h={42} r={10} />
                <Bar w={158} h={42} r={10} />
              </div>
            </div>
            <div style={{ height: 42 }} />
            {times(8, (i) => (
              <div className="sk-row sk-tr" key={i} style={{ height: 64, borderBottom: 0, paddingInline: 18 }}>
                <Bar w={38} h={38} r={19} />
                <span className="sk-stack">
                  <Bar w="min(130px,60%)" h={14} />
                  <Bar w={70} h={11} />
                </span>
                <Bar w={110} h={26} r={13} />
                <Bar w={140} h={14} />
                <Bar w={34} h={14} />
              </div>
            ))}
          </section>
        </div>
      </div>
    </>
  );
}

function SettingsSkeleton() {
  return (
    <PanelOutline title="Payroll settings" className=" lt" bar={<Bar w="min(591px,100%)" h={40} r={10} />}>
      {entries(6)}
    </PanelOutline>
  );
}

/** The rows of a table of pay runs, or of the people in one. */
const payRows = (n: number) => (
  <>
    <div className="sk-th" />
    {times(n, (i) => (
      <div className="sk-row sk-tr" key={i}>
        <span className="sk-stack">
          <Bar w="min(150px,60%)" h={14} />
          <Bar w="min(90px,40%)" h={11} />
        </span>
        {times(5, (k) => (
          <Bar key={k} w={80} h={13} />
        ))}
      </div>
    ))}
  </>
);
function AllRunsSkeleton() {
  return (
    <PanelOutline
      title="Pay employees"
      className=" lt"
      bar={
        <>
          <span className="grow" />
          <Bar w={148} h={38} r={10} />
        </>
      }
    >
      <div className="lt-tools">
        {pills([139, 80, 137, 106])}
        <Bar w={88} h={38} r={10} />
      </div>
      {payRows(6)}
    </PanelOutline>
  );
}
/** A report, and Payroll history: what it covers, then its rows. */
function ReportSkeleton({ title = "", fields = 4 }: { title?: string; fields?: number }) {
  return (
    <PanelOutline title={title} className=" lt" bar={<span className="grow" />}>
      <div className="prx-filter rp-ask">
        <div>
          {times(fields, (i) => (
            <Bar key={i} w="100%" h={66} r={10} />
          ))}
        </div>
      </div>
      {payRows(6)}
    </PanelOutline>
  );
}
function ReportsSkeleton() {
  return (
    <PanelOutline title="Payroll reports" className=" lt" bar={null}>
      <div className="ps-body">
        {times(3, (i) => (
          <div className="ps-part" key={i}>
            <Bar w={110} h={16} />
            <div className="rp-grid">
              {times(3, (k) => (
                <Bar key={k} w="100%" h={76} r={12} />
              ))}
            </div>
          </div>
        ))}
      </div>
    </PanelOutline>
  );
}
function SetupSkeleton() {
  return (
    <PanelOutline title="" className=" lt gs-page" bar={null}>
        <div className="gs">
          <Bar w={220} h={26} />
          <Bar w="min(420px,80%)" h={14} />
          <Bar w="100%" h={8} r={4} />
          {times(5, (i) => (
            <Bar key={i} w="100%" h={84} r={12} />
          ))}
        </div>
    </PanelOutline>
  );
}
function StpSkeleton() {
  return (
    <PanelOutline
      title="Single Touch Payroll"
      className=" lt"
      bar={
        <>
          <Bar w={216} h={40} r={10} />
          <span className="grow" />
          <Bar w={176} h={38} r={10} />
        </>
      }
    >
      <div className="stp-body">
        <Bar w="100%" h={46} r={10} />
      </div>
      <div className="stp-figs">
        {times(3, (i) => (
          <div key={i} style={{ minHeight: 104 }} />
        ))}
      </div>
      {payRows(4)}
    </PanelOutline>
  );
}
function SuperSkeleton() {
  return (
    <PanelOutline title="Superannuation" className=" lt" bar={null}>
      <div className="stp-body">
        <Bar w="100%" h={46} r={10} />
      </div>
      <div className="stp-figs">
        {times(3, (i) => (
          <div key={i} style={{ minHeight: 104 }} />
        ))}
      </div>
      <div className="lt-tools su-tools">{pills([76, 108, 116, 91])}</div>
      {payRows(4)}
    </PanelOutline>
  );
}
/** The title, and the figures across the top: a pay run's and a payslip's. */
const RunTop = () => (
  <>
    <div className="inv2-head prx-head">
      <Bar w={40} h={40} r={10} />
      <span className="sk-stack edt-top-text">
        <Bar w="min(230px,50vw)" h={12} />
        <Bar w="min(330px,60vw)" h={24} />
      </span>
    </div>
    <div className="prx-tiles n6">
      {times(6, (i) => (
        <div className="sk-stack" key={i}>
          <Bar w={76} h={12} />
          <Bar w={104} h={20} />
        </div>
      ))}
    </div>
  </>
);
const RunFoot = () => (
  <div className="edt-card inv2-foot prx-bar">
    <Bar w={128} h={40} r={10} />
    <span className="grow" />
    <Bar w="min(330px,40vw)" h={40} r={10} />
  </div>
);
/** One pay run, a draft or a confirmed one: the figures and the card of the people in it. */
function RunSkeleton() {
  return (
    <>
      <Head />
      <div className="container px flush" aria-hidden="true">
        <div className="inv2 ts prx">
          <RunTop />
          <div className="edt-card pr-card prx-people">
            <header>
              <Bar w={170} h={17} />
            </header>
            {payRows(6)}
          </div>
          <RunFoot />
        </div>
      </div>
    </>
  );
}
/** One payslip: the figures, whose it is, and a card for each part of it. */
function SlipSkeleton() {
  return (
    <>
      <Head />
      <div className="container px flush" aria-hidden="true">
        <div className="inv2 ts prx prx-slip">
          <RunTop />
          <div className="edt-card prx-who">
            <Bar w={250} h={40} r={10} />
            <span className="sk-stack prx-who-name">
              <Bar w={130} h={15} />
              <Bar w={190} h={12} />
            </span>
            <Bar w={130} h={34} />
          </div>
          <div className="prx-cards">
            {times(4, (i) => (
              <div className="edt-card prx-card" key={i}>
                <header>
                  <Bar w={120} h={17} />
                </header>
                {times(2, (j) => (
                  <div className="prx-line two" key={j}>
                    <Bar w="60%" h={14} />
                    <span className="prx-amt">
                      <Bar w={76} h={14} />
                    </span>
                  </div>
                ))}
              </div>
            ))}
          </div>
          <RunFoot />
        </div>
      </div>
    </>
  );
}

/** One timesheet: the title, the card about it and the card of hours. */
function SheetSkeleton() {
  return (
    <>
      <Head />
      <div className="container px flush" aria-hidden="true">
        <div className="inv2 ts tsd">
          <div className="inv2-head">
            <Bar w={42} h={42} r={10} />
            <span className="sk-stack edt-top-text">
              <Bar w={76} h={13} />
              <Bar w="min(440px,60vw)" h={27} />
            </span>
            <span className="ts-pills">
              <Bar w={250} h={42} r={12} />
            </span>
          </div>
          <div className="edt-card ts-top">
            <Bar w={46} h={46} r={23} />
            <span className="sk-stack ts-who">
              <Bar w={130} h={16} />
              <Bar w={220} h={13} />
            </span>
            <Bar w={380} h={76} r={10} />
          </div>
          <div className="edt-card ts-card">
            {times(2, (i) => (
              <div className="ts-week" key={i}>
                <Bar w={200} h={24} />
                <Bar w="100%" h={150} r={10} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}

/**
 * What a business's page shows while it loads: its own outline, by its address, in the places the page will have, so
 * the panel doesn't change size when the page arrives (user request 2026-12-11).
 */
export function PageOutline() {
  const at = (usePathname() ?? "").replace(/^[/]o[/][^/]+/, "").split("/").filter(Boolean);
  if (at[0] === "pay-runs") return at[1] === "all" ? <AllRunsSkeleton /> : at[2] ? <SlipSkeleton /> : <RunSkeleton />;
  if (at[0] === "stp") return <StpSkeleton />;
  if (at[0] === "super") return <SuperSkeleton />;
  if (at[0] === "leave") return <LeaveSkeleton />;
  if (at[0] === "timesheets") return at[1] ? <SheetSkeleton /> : <SheetsSkeleton />;
  if (at[0] === "settings") return <SettingsSkeleton />;
  if (at[0] === "reports") return at[1] ? <ReportSkeleton /> : <ReportsSkeleton />;
  if (at[0] === "history") return <ReportSkeleton title="Payroll history" fields={6} />;
  if (at[0] === "setup") return <SetupSkeleton />;
  if (at[0] !== "employees") return <OverviewSkeleton />;
  if (!at[1]) return <EmployeesSkeleton />;
  if (at[1] === "new") return <NewEmployeeSkeleton />;
  if (at[1] === "invite") return <InviteSkeleton />;
  if (at[1] === "import") return <ImportSkeleton />;
  if (at[1] === "pay-rates") return <PayRatesSkeleton />;
  if (at[1] === "onboarding") return <ReviewSkeleton />;
  return at[2] === "update" ? <UpdateSkeleton /> : <EmployeeSkeleton />;
}

/** The same, inside the business's frame (the `loading.tsx` files under `o/[clientId]`). */
export function PageLoading() {
  return (
    <>
      <p className="sr" role="status">
        Loading…
      </p>
      <PageOutline />
    </>
  );
}

/** An employee's own page: the header, the back button and title, the summary strip, the tabs, then the Personal details card. */
function EmployeeSkeleton() {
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
    <>
      <Head />
      <div className="container px flush" aria-hidden="true">
        <div className="edt empx">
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
              <div className="edt-side">
                <span className="edt-side-h" style={{ alignItems: "center" }}>
                  <Bar w={34} h={34} r={10} />
                  <Bar w={130} h={15} />
                </span>
                <div className="edt-photo-card">
                  <Bar w={112} h={112} r={56} />
                  <div className="edt-photo-do">
                    <Bar w="100%" h={38} r={10} />
                  </div>
                </div>
              </div>
              {fields(6)}
            </div>
            <div className="edt-sec">
              <Bar w={150} h={15} />
              {fields(6)}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

/** The New employee page: the business header, the title, and the Personal details form with no photo. */
function NewEmployeeSkeleton() {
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
    <>
      <Head />
      <div className="container px flush" aria-hidden="true">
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
    </>
  );
}

/** An invite's Review: the business header, the title, the card about the person, the groups' cards and the foot bar. */
function ReviewSkeleton() {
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
    <>
      <Head />
      <div className="container px flush" aria-hidden="true">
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
    </>
  );
}

/** The Update page (the invite's layout): the business header, the title, the two cards, the summary card and the foot bar. */
function UpdateSkeleton() {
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
    <>
      <Head />
      <div className="container px flush" aria-hidden="true">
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
    </>
  );
}

/** Import employees: the business header, the title card with the three steps, and the upload card's two panels. */
function ImportSkeleton() {
  return (
    <>
      <Head />
      <div className="container px flush" aria-hidden="true">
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
    </>
  );
}

/** Update pay rates: the business header, the title with the steps pill, the awards beside three cards, the foot bar. */
function PayRatesSkeleton() {
  return (
    <>
      <Head />
      <div className="container px flush" aria-hidden="true">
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
    </>
  );
}

/** The self-onboarding invite: the business header, then one card with the title and the form's sections. */
function InviteSkeleton() {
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
    <>
      <Head />
      <div className="container px flush" aria-hidden="true">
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
    </>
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
