"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, useTransition, type DragEvent, type ReactNode } from "react";
import { Duo, type DuoName } from "@/components/ui/duo-icons";
import type { BusinessRow } from "./business-rows";
import { STAGES, type Stage } from "./business-stages";

/** Accountant Genie's address, for "Open in Accountant Genie" (public: it's only a link). Unset = no link. */
const AG_URL = (process.env.NEXT_PUBLIC_AG_URL ?? "").replace(/\/$/, "");

/** Each stage's picture and colour, on the pipeline tiles, the steps and the list's status pill. */
const LOOK: Record<Stage, { icon: DuoName; tone: string }> = {
  none: { icon: "sliders", tone: "slate" },
  employees: { icon: "useradd", tone: "green" },
  draft: { icon: "draft", tone: "amber" },
  gross: { icon: "badge", tone: "green" },
};
/** What to say when a stage's tab has no business in it: the news, then how a business gets there. */
const STAGE_EMPTY: Record<Stage, [string, string]> = {
  none: ["Every business has its payroll under way.", "A business shows here until its first employee is added."],
  employees: ["No business is waiting for its first pay run.", "A business shows here once it has employees and no pay run yet."],
  draft: ["No pay run is in draft.", "A business shows here while its pay run is being worked on."],
  gross: ["No pay run has its gross pay confirmed yet.", "A business shows here once you confirm the gross pay of its pay run."],
};
const STAGE_LABEL = Object.fromEntries(STAGES.map((s) => [s.key, s.label])) as Record<Stage, string>;

/* ---- list or cards: the person's choice, kept in this browser. List unless they chose cards (user request 2026-12-08) ---- */
type View = "cards" | "list";
const VIEW_KEY = "agp-biz-view";
let chosen: View | null = null;
const watchers = new Set<() => void>();
function watchView(cb: () => void) {
  watchers.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    watchers.delete(cb);
    window.removeEventListener("storage", cb);
  };
}
function readView(): View {
  if (chosen) return chosen;
  try {
    return window.localStorage.getItem(VIEW_KEY) === "cards" ? "cards" : "list";
  } catch {
    return "list";
  }
}
function saveView(v: View) {
  chosen = v;
  try {
    window.localStorage.setItem(VIEW_KEY, v);
  } catch {
    // private browsing: the choice lasts for this visit only
  }
  watchers.forEach((w) => w());
}

/* ---- the "Not set up" cards in the person's own order (drag and drop), kept in this browser ---- */
const ORDER_KEY = "agp-biz-order";
const NO_ORDER: string[] = [];
let orderRaw: string | null | undefined;
let orderList: string[] = NO_ORDER;
/** The saved order could not be written (private browsing): it lasts for this visit only. */
let orderInMemory = false;
function readOrder(): string[] {
  if (orderInMemory) return orderList;
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(ORDER_KEY);
  } catch {
    return orderList;
  }
  if (raw === orderRaw) return orderList;
  orderRaw = raw;
  try {
    const v: unknown = JSON.parse(raw ?? "[]");
    orderList = Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : NO_ORDER;
  } catch {
    orderList = NO_ORDER;
  }
  return orderList;
}
/** Saves the order (business ids, first to last); null goes back to A to Z. */
function saveOrder(ids: string[] | null) {
  orderList = ids ?? NO_ORDER;
  orderRaw = ids ? JSON.stringify(ids) : null;
  try {
    if (ids) window.localStorage.setItem(ORDER_KEY, orderRaw as string);
    else window.localStorage.removeItem(ORDER_KEY);
    orderInMemory = false;
  } catch {
    orderInMemory = true;
  }
  watchers.forEach((w) => w());
}
/** `ids` with `id` moved to where `target` is: before it when it came from later in the list, after it when from earlier. */
function moved(ids: string[], id: string, target: string): string[] {
  const from = ids.indexOf(id);
  const to = ids.indexOf(target);
  if (from < 0 || to < 0 || from === to) return ids;
  const next = ids.filter((x) => x !== id);
  next.splice(to, 0, id);
  return next;
}
function inOrder(list: BusinessRow[], ids: string[]): BusinessRow[] {
  if (!ids.length) return list;
  const at = new Map(ids.map((id, i) => [id, i]));
  return [...list].sort((a, b) => (at.get(a.id) ?? 1e9) - (at.get(b.id) ?? 1e9));
}

/* ---- a slow clock for "Synced 3 min ago": moves every half minute; 0 on the server and for the first paint ---- */
const TICK = 30_000;
function watchClock(cb: () => void) {
  const t = setInterval(cb, TICK);
  return () => clearInterval(t);
}
const readClock = () => Math.floor(Date.now() / TICK);
function syncedText(at: string | null, tick: number): string {
  if (!at) return "Not read from Accountant Genie yet";
  if (!tick) return "Synced";
  const then = new Date(at);
  const mins = Math.floor((tick * TICK - then.getTime()) / 60_000);
  if (mins < 1) return "Synced just now";
  if (mins < 60) return `Synced ${mins} min ago`;
  const time = then.toLocaleTimeString("en-AU", { hour: "numeric", minute: "2-digit" });
  return mins < 24 * 60 ? `Synced at ${time}` : `Synced ${then.toLocaleDateString("en-AU", { day: "numeric", month: "short" })}, ${time}`;
}

/** What "Refresh" answers (the server action in src/app/business-actions.ts). */
export type RefreshResult = { ok: true } | { error: string };

/** When the list was last read from Accountant Genie, and the button that reads it again now. */
function SyncStatus({ at, refresh, say }: { at: string | null; refresh: () => Promise<RefreshResult>; say: (msg: string) => void }) {
  const tick = useSyncExternalStore(watchClock, readClock, () => 0);
  const [busy, start] = useTransition();
  const run = () => {
    if (busy) return;
    start(async () => {
      try {
        const r = await refresh();
        say("error" in r ? r.error : "Up to date with Accountant Genie");
      } catch {
        say("Couldn't refresh. Check your connection and try again.");
      }
    });
  };
  return (
    <div className="dir-sync">
      <span role="status">{busy ? "Refreshing…" : syncedText(at, tick)}</span>
      <button type="button" className="sync-btn" aria-disabled={busy} title="Read the businesses from Accountant Genie again" onClick={run}>
        <svg className={busy ? "spin" : undefined} width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M13.5 8a5.5 5.5 0 1 1-1.6-3.9M13.5 2.5v2.6h-2.6" />
        </svg>
        Refresh
      </button>
    </div>
  );
}

const digits = (s: string) => s.replace(/\D/g, "");
const uniq = (list: string[]) => [...new Set(list.filter(Boolean))].sort();

/** The business's coloured tile with its picture. */
function Tile({ row, size }: { row: BusinessRow; size: number }) {
  return (
    <span className={`biz-tile g${row.tone}`} aria-hidden="true">
      <Duo name={row.icon} size={size} />
    </span>
  );
}

/** Entity type, state and (staff view) the firm, under the name. */
function Meta({ row, showFirm }: { row: BusinessRow; showFirm: boolean }) {
  return (
    <div className="biz-meta">
      {row.entity && (
        <span>
          <Duo name={/company/i.test(row.entity) ? "tower" : "person"} size={17} />
          {row.entity}
        </span>
      )}
      {row.state && (
        <span>
          <Duo name="pin" size={17} />
          {row.state}
        </span>
      )}
      {showFirm && (
        <span>
          <Duo name="case" size={17} />
          {row.firm || "No firm name"}
        </span>
      )}
      {row.archived && <em>Archived</em>}
    </div>
  );
}

/** The button that opens the pay run screen: the filled one while there is something to do, the soft one otherwise. */
function GoLink({ row }: { row: BusinessRow }) {
  const todo = row.canEdit && (row.stage === "employees" || row.stage === "draft");
  const icon: DuoName = todo ? "play" : row.stage === "none" && row.canEdit ? "sliders" : "note";
  return (
    <Link href={`/o/${row.id}/pay-runs`} draggable={false} className={`bbtn ${todo ? "primary" : "soft"}`}>
      <Duo name={icon} size={20} />
      {row.action}
    </Link>
  );
}

function EmployeesLink({ row }: { row: BusinessRow }) {
  return (
    <Link href={`/o/${row.id}/employees`} draggable={false} className="bbtn">
      <Duo name="users" size={20} />
      Employees
    </Link>
  );
}

const STEP_SAYS = { done: "Done", current: "Now", next: "To do" };

/** The four steps of a business's payroll, for its card's progress bar: done, the one being worked on, and what's next. */
function stepsOf(row: BusinessRow) {
  const at = STAGES.findIndex((s) => s.key === row.stage);
  return STAGES.map((s, i) => {
    const state: keyof typeof STEP_SAYS = i < at || (i === at && row.stage !== "draft") ? "done" : i === at ? "current" : "next";
    return { key: s.key, label: i === 0 ? "Payroll set up" : s.label, state };
  });
}

/** How far a business's payroll has got, on its card: the four steps as a slim bar, the stage, when it was saved, and what comes next. */
function Progress({ row }: { row: BusinessRow }) {
  return (
    <div className="bprog">
      <ol className="bprog-bar">
        {stepsOf(row).map((s) => (
          <li key={s.key} className={s.state}>
            <span className="sr">
              {s.label}: {STEP_SAYS[s.state]}
            </span>
          </li>
        ))}
      </ol>
      <div className="bprog-text">
        <b>{STAGE_LABEL[row.stage]}</b>
        {row.note && <small>{row.note}</small>}
      </div>
      {row.next && <p className="bcard-next">{row.next}</p>}
    </div>
  );
}

/** Cards view: how many of each group show before "Show all" (user request 2026-12-08). A search shows every match. */
const LIVE_LIMIT = 4;
const IDLE_LIMIT = 8;

/** Under a group's cards when some are held back: shows them all, or goes back to the first few. */
function ShowAll({ open, total, limit, group, onToggle }: { open: boolean; total: number; limit: number; group: string; onToggle: () => void }) {
  if (total <= limit) return null;
  return (
    <div className="bgrid-more">
      <button type="button" className="bbtn" aria-expanded={open} aria-label={open ? `Show only the first ${limit} ${group}` : `Show all ${total} ${group}`} onClick={onToggle}>
        {open ? `Show first ${limit}` : `Show all ${total}`}
      </button>
    </div>
  );
}

/** A "Not set up" card's place among the others: dragging it, and the keyboard way to move it. */
interface Sort {
  dragging: boolean;
  onStart: () => void;
  onOver: (e: DragEvent<HTMLLIElement>) => void;
  onEnd: () => void;
  /** One place earlier (-1) or later (1). */
  onStep: (by: -1 | 1) => void;
}

/**
 * A business as a card: who it is, its ABN and employees, how far its payroll has got (once it is under way), and the
 * two ways in. With `sort` (the "Not set up" cards) it can be dragged to another place among the cards, or moved with
 * the arrow keys on its grip. Its "..." menu has one item, Edit in Accountant Genie (user request 2026-12-08: nothing
 * else there).
 */
function GridCard({ row, showFirm, open, onMenu, sort }: { row: BusinessRow; showFirm: boolean; open: boolean; onMenu: (id: string | null) => void; sort?: Sort }) {
  /** The business is edited in Accountant Genie: the menu's one item, for people who may change it. */
  const canEdit = Boolean(AG_URL) && row.canEdit;
  return (
    <li
      className={`bcard${row.archived ? " archived" : ""}${sort?.dragging ? " dragging" : ""}`}
      draggable={sort ? true : undefined}
      onDragStart={
        sort &&
        ((e) => {
          e.dataTransfer.effectAllowed = "move";
          e.dataTransfer.setData("text/plain", row.name);
          sort.onStart();
        })
      }
      onDragOver={sort?.onOver}
      onDragEnd={sort?.onEnd}
    >
      <div className="bcard-head">
        <Tile row={row} size={30} />
        <div>
          <h4 className="biz-h">
            <Link href={`/o/${row.id}`} className="biz-name" draggable={false}>
              {row.name}
            </Link>
          </h4>
          <Meta row={row} showFirm={showFirm} />
        </div>
        {sort && (
          // not a <button>: Firefox won't start a drag from a button inside a draggable card
          <span
            role="button"
            tabIndex={0}
            className="biz-tap biz-grip"
            title="Drag to move this card"
            aria-label={`Move ${row.name}: drag the card, or press the arrow keys`}
            onKeyDown={(e) => {
              const by = e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : 0;
              if (!by) return;
              e.preventDefault();
              sort.onStep(by);
            }}
          >
            <svg width="18" height="18" viewBox="0 0 18 18" fill="currentColor" aria-hidden="true">
              <circle cx="6.5" cy="4" r="1.4" />
              <circle cx="11.5" cy="4" r="1.4" />
              <circle cx="6.5" cy="9" r="1.4" />
              <circle cx="11.5" cy="9" r="1.4" />
              <circle cx="6.5" cy="14" r="1.4" />
              <circle cx="11.5" cy="14" r="1.4" />
            </svg>
          </span>
        )}
        {canEdit && (
          <button
            type="button"
            className="biz-tap biz-more"
            data-pop
            data-pop-opener
            aria-haspopup="menu"
            aria-expanded={open}
            aria-label={`More options for ${row.name}`}
            onClick={() => onMenu(open ? null : row.id)}
          >
            <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
              <circle cx="4" cy="10" r="1.7" />
              <circle cx="10" cy="10" r="1.7" />
              <circle cx="16" cy="10" r="1.7" />
            </svg>
          </button>
        )}
      </div>
      {open && canEdit && (
        <div className="biz-menu" role="menu" data-pop>
          <a role="menuitem" href={`${AG_URL}/clients/${encodeURIComponent(row.id)}/details`} draggable={false} onClick={() => onMenu(null)}>
            <Duo name="draft" size={20} />
            Edit in Accountant Genie
          </a>
        </div>
      )}
      <div className="bcard-facts">
        <div>
          <Duo name="card" size={25} />
          <span>
            <small>ABN</small>
            <b className="num">{row.abn || "Not recorded"}</b>
          </span>
        </div>
        <div>
          <Duo name="users" size={25} />
          <span>
            <small>Employees</small>
            <b className="num">{row.employees}</b>
          </span>
        </div>
      </div>
      {row.stage !== "none" && <Progress row={row} />}
      <div className="bcard-btns">
        <EmployeesLink row={row} />
        <GoLink row={row} />
      </div>
    </li>
  );
}

/* ---- the list's order: a column heading sorts by it, and again turns it round. In the address as ?sort=name / -name ---- */
type SortKey = "name" | "employees" | "stage";
const SORT_KEYS: readonly SortKey[] = ["name", "employees", "stage"];
interface ListSort {
  key: SortKey;
  down: boolean;
}
const readSort = (v: string | null): ListSort | null => {
  const key = (v ?? "").replace(/^-/, "") as SortKey;
  return SORT_KEYS.includes(key) ? { key, down: (v ?? "").startsWith("-") } : null;
};
function sorted(rows: BusinessRow[], sort: ListSort | null): BusinessRow[] {
  if (!sort) return rows;
  const stageAt = (r: BusinessRow) => STAGES.findIndex((s) => s.key === r.stage);
  const by: Record<SortKey, (a: BusinessRow, b: BusinessRow) => number> = {
    name: (a, b) => a.name.localeCompare(b.name, "en-AU", { sensitivity: "base" }),
    employees: (a, b) => a.employees - b.employees,
    stage: (a, b) => stageAt(a) - stageAt(b),
  };
  const dir = sort.down ? -1 : 1;
  return [...rows].sort((a, b) => dir * by[sort.key](a, b) || by.name(a, b));
}

const COLS: { label: string; icon: DuoName; key?: SortKey }[] = [
  { label: "Business", icon: "tower", key: "name" },
  { label: "ABN", icon: "card" },
  { label: "Employees", icon: "users", key: "employees" },
  { label: "Payroll", icon: "note", key: "stage" },
];

/**
 * The same businesses as rows under column headings, for firms with many. With `onSort` the Business, Employees
 * and Payroll headings are buttons that sort by that column.
 */
function BusinessRows({ rows, showFirm, sort = null, onSort }: { rows: BusinessRow[]; showFirm: boolean; sort?: ListSort | null; onSort?: (key: SortKey) => void }) {
  return (
    <>
      <div className="biz-cols" role={onSort ? "group" : undefined} aria-label={onSort ? "Sort the list" : undefined} aria-hidden={onSort ? undefined : true}>
        {COLS.map((c) => {
          const on = sort?.key === c.key;
          return c.key && onSort ? (
            <button
              key={c.label}
              type="button"
              className={on ? "on" : undefined}
              aria-pressed={on}
              title={`Sort by ${c.label.toLowerCase()}`}
              onClick={() => onSort(c.key as SortKey)}
            >
              <Duo name={c.icon} size={18} />
              {c.label}
              <svg className={`biz-sort${on && sort?.down ? " down" : ""}`} width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M6 10V2M2.5 5.5 6 2l3.5 3.5" />
              </svg>
              {on && <span className="sr">, sorted {sort?.down ? "high to low" : "low to high"}</span>}
            </button>
          ) : (
            <span key={c.label}>
              <Duo name={c.icon} size={18} />
              {c.label}
            </span>
          );
        })}
        <span />
      </div>
      <ul className="biz-list">
        {rows.map((r) => (
          <li key={r.id} className={`biz-row${r.archived ? " archived" : ""}`}>
            <div className="biz-row-id">
              <Tile row={r} size={25} />
              <div>
                <Link href={`/o/${r.id}`} className="biz-name">
                  {r.name}
                </Link>
                <div className="biz-row-sub">
                  {[r.entity, r.state, showFirm ? r.firm || "No firm name" : "", r.archived ? "Archived" : ""].filter(Boolean).join(" · ")}
                </div>
              </div>
            </div>
            <div className="biz-row-abn">
              <span className="biz-lbl">ABN </span>
              <span className="num">{r.abn || "Not recorded"}</span>
            </div>
            <div className="biz-row-emps">
              <span className="biz-lbl">Employees </span>
              <span className="num">{r.employees}</span>
            </div>
            <div className="biz-row-stage">
              <span className={`biz-pill s-${r.stage}`}>
                <Duo name={LOOK[r.stage].icon} size={18} />
                {STAGE_LABEL[r.stage]}
              </span>
              {r.note && <small>{r.note}</small>}
            </div>
            <div className="biz-row-go">
              <EmployeesLink row={r} />
              <GoLink row={r} />
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

/**
 * The businesses page beside the side bar, from the user's "Payroll businesses, redesign" file (2026-12-08): a blue
 * masthead (title, a line about the firm, search with State and Type filters, Add in Accountant Genie), the
 * payroll pipeline tiles lifted over its lower edge (a tile filters the list), then one table panel (`.dir-table`,
 * user request 2026-12-08) holding the count, the Cards / List switch and the businesses: as cards (a band per
 * group: those under way as rows with their four steps, the rest in a grid) or as a list under column headings.
 * Used by the firm's home and, with firms shown, by the staff view.
 */
export function BusinessDirectory({
  title,
  sub,
  rows,
  archived = [],
  showFirm = false,
  addHref,
  sync,
  notices,
  foot,
  emptyText,
}: {
  title: string;
  sub: ReactNode;
  rows: BusinessRow[];
  /** Businesses archived in Accountant Genie: listed apart, view only. */
  archived?: BusinessRow[];
  showFirm?: boolean;
  /** Where a business is added (Accountant Genie's clients page). */
  addHref?: string | null;
  /** The firm's own list: when it was last read from Accountant Genie, and the action that reads it again. */
  sync?: { at: string | null; refresh: () => Promise<RefreshResult> };
  notices?: ReactNode;
  foot: ReactNode;
  /** What to say when there are no businesses at all. */
  emptyText: string;
}) {
  // The filters live in the address (?q, ?stage, ?state, ?type), so they survive a reload and Back from a business.
  const params = useSearchParams();
  const [query, setQuery] = useState(() => params.get("q") ?? "");
  /** The one thing open: the filters, or a card's menu (its business id). */
  const [pop, setPop] = useState<string | null>(null);
  const [toast, setToast] = useState("");
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const view = useSyncExternalStore<View>(watchView, readView, () => "list");
  const order = useSyncExternalStore(watchView, readOrder, () => NO_ORDER);
  /** The card being dragged, and the order while it moves (saved when it is dropped). */
  const [drag, setDrag] = useState<{ id: string; ids: string[] } | null>(null);
  /** Cards view: the groups opened with "Show all". */
  const [all, setAll] = useState({ live: false, idle: false });
  const dragTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const endDrag = () => {
    clearTimeout(dragTimer.current);
    setDrag(null);
  };
  const search = useRef<HTMLInputElement>(null);
  const pipe = useRef<HTMLDivElement>(null);

  // "/" jumps to the search.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      e.preventDefault();
      search.current?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  // The filters and a card's menu close on a press outside them and on Escape (focus goes back to the opener).
  useEffect(() => {
    if (!pop) return;
    const onDown = (e: PointerEvent) => {
      if (!(e.target as Element | null)?.closest?.("[data-pop]")) setPop(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      document.querySelector<HTMLElement>('[data-pop-opener][aria-expanded="true"]')?.focus();
      setPop(null);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [pop]);

  useEffect(
    () => () => {
      clearTimeout(toastTimer.current);
      clearTimeout(dragTimer.current);
    },
    [],
  );
  const say = (msg: string) => {
    setToast(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 3000);
  };

  const states = uniq(rows.map((r) => r.state));
  const entities = uniq(rows.map((r) => r.entity));
  const chosenParam = (name: string, allowed: readonly string[]) => {
    const v = params.get(name) ?? "";
    return allowed.includes(v) ? v : "";
  };
  const stage = (chosenParam("stage", STAGES.map((s) => s.key)) || "all") as Stage | "all";
  const state = chosenParam("state", states);
  const entity = chosenParam("type", entities);
  /** Writes the filters to the address without a navigation; `useSearchParams` follows it. Empty values are left out. */
  const writeParams = (changes: Record<string, string>) => {
    const next = new URLSearchParams(window.location.search);
    for (const [name, value] of Object.entries(changes)) next.set(name, value);
    const kept = [...next].filter(([, value]) => value);
    const qs = new URLSearchParams(kept).toString();
    window.history.replaceState(null, "", qs ? `?${qs}` : window.location.pathname);
  };
  const setStage = (v: Stage | "all") => writeParams({ stage: v === "all" ? "" : v });
  const setState = (v: string) => writeParams({ state: v });
  const setEntity = (v: string) => writeParams({ type: v });
  const listSort = readSort(params.get("sort"));
  /** A heading sorts by its column; pressed again it turns the order round; a third time goes back to A to Z. */
  const sortBy = (key: SortKey) =>
    writeParams({ sort: listSort?.key !== key ? (key === "name" ? "name" : `-${key}`) : listSort.down === (key === "name") ? "" : listSort.down ? key : `-${key}` });
  // The search text follows into the address a moment after typing stops (browsers limit how often it may change).
  useEffect(() => {
    const text = query.trim();
    const t = setTimeout(() => {
      if ((new URLSearchParams(window.location.search).get("q") ?? "") !== text) writeParams({ q: text });
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- writeParams only reads the address
  }, [query]);
  const canFilter = states.length > 1 || entities.length > 1;
  // Small screens: the tabs are one row that scrolls sideways, so the chosen one is brought into view.
  useEffect(() => {
    const row = pipe.current;
    const on = row?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (row && on && row.scrollWidth > row.clientWidth) row.scrollLeft = on.offsetLeft - (row.clientWidth - on.offsetWidth) / 2;
  }, [stage]);

  const q = query.trim().toLowerCase();
  const qDigits = digits(q);
  const found = rows.filter(
    (r) =>
      (!state || r.state === state) &&
      (!entity || r.entity === entity) &&
      (!q || r.name.toLowerCase().includes(q) || (showFirm && r.firm.toLowerCase().includes(q)) || (qDigits.length > 1 && digits(r.abn).includes(qDigits))),
  );
  const shown = stage === "all" ? found : found.filter((r) => r.stage === stage);
  const narrowed = Boolean(q || state || entity || stage !== "all");
  const reset = () => {
    setQuery("");
    writeParams({ q: "", stage: "", state: "", type: "" });
  };
  const live = shown.filter((r) => r.stage !== "none");
  // "Not set up" in the person's own order; a filter shows fewer of them but keeps everyone's place
  const idleAll = inOrder(rows.filter((r) => r.stage === "none"), drag?.ids ?? order);
  const idleIds = idleAll.map((r) => r.id);
  const idle = idleAll.filter((r) => shown.includes(r));
  // cards view shows the first few of each group; a search shows every match
  const liveShown = q || all.live ? live : live.slice(0, LIVE_LIMIT);
  const idleShown = q || all.idle ? idle : idle.slice(0, IDLE_LIMIT);
  const addCard = Boolean(addHref) && !narrowed;
  const sortFor = (r: BusinessRow, i: number): Sort | undefined =>
    idle.length < 2
      ? undefined
      : {
          dragging: drag?.id === r.id,
          // a moment later, so the browser takes its picture of the card before it is dimmed (`endDrag` cancels it
          // when the drag is over before then)
          onStart: () => {
            setPop(null);
            clearTimeout(dragTimer.current);
            dragTimer.current = setTimeout(() => setDrag({ id: r.id, ids: idleIds }), 0);
          },
          onOver: (e) => {
            if (!drag) return;
            e.preventDefault();
            e.dataTransfer.dropEffect = "move";
            if (drag.id !== r.id) setDrag({ id: drag.id, ids: moved(drag.ids, drag.id, r.id) });
          },
          onEnd: endDrag,
          onStep: (by) => {
            const other = idle[i + by];
            if (!other) return;
            saveOrder(moved(idleIds, r.id, other.id));
            say(`${r.name} is now ${i + by + 1} of ${idle.length}`);
          },
        };
  const chips: { key: string; label: string; clear: () => void }[] = [
    ...(q ? [{ key: "q", label: `“${query.trim()}”`, clear: () => setQuery("") }] : []),
    ...(stage !== "all" ? [{ key: "stage", label: STAGE_LABEL[stage], clear: () => setStage("all") }] : []),
    ...(state ? [{ key: "state", label: state, clear: () => setState("") }] : []),
    ...(entity ? [{ key: "type", label: entity, clear: () => setEntity("") }] : []),
  ];

  const tiles: { key: Stage | "all"; label: string; icon: DuoName; tone: string; n: number }[] = [
    { key: "all", label: "All businesses", icon: "tower", tone: "blue", n: found.length },
    ...STAGES.map((s) => ({ key: s.key, label: s.label, ...LOOK[s.key], n: found.filter((r) => r.stage === s.key).length })),
  ];

  return (
    <main className="dir">
      <section className={`masthead${rows.length ? "" : " flat"}`}>
        <div className="masthead-bg" aria-hidden="true">
          <svg viewBox="0 0 1416 240" preserveAspectRatio="none">
            <path d="M0 190C150 110 310 100 470 145s330 85 520 15S1290 46 1416 85v155H0z" fill="#fff" fillOpacity=".07" />
            <path d="M0 230c190-46 340-115 560-85s330 70 520 23 250-85 336-70v142H0z" fill="#fff" fillOpacity=".07" />
          </svg>
        </div>
        <div className="masthead-in">
          <div className="masthead-text">
            <h1>{title}</h1>
            <p className="masthead-sub">{sub}</p>
          </div>
          {(rows.length > 0 || addHref) && (
            <div className="masthead-tools">
              {rows.length > 0 && (
                <div className="masthead-search" data-pop>
                  <Duo name="search" size={22} />
                  <input
                    ref={search}
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    aria-label="Search businesses"
                    placeholder={showFirm ? "Search by business, firm or ABN..." : "Search by business name or ABN..."}
                  />
                  {!query && (
                    <kbd className={`masthead-key${canFilter ? " shifted" : ""}`} aria-hidden="true" title="Press / to search">
                      /
                    </kbd>
                  )}
                  {canFilter && (
                    <button
                      type="button"
                      className={`filter-btn${state || entity ? " on" : ""}`}
                      data-pop-opener
                      aria-label="Filter by state and type"
                      aria-expanded={pop === "filter"}
                      aria-controls="biz-filters"
                      onClick={() => setPop(pop === "filter" ? null : "filter")}
                    >
                      <Duo name="funnel" size={21} />
                    </button>
                  )}
                  {pop === "filter" && (
                    <div className="filter-pop" id="biz-filters">
                      {states.length > 1 && (
                        <div role="group" aria-labelledby="biz-filter-state">
                          <p id="biz-filter-state">
                            <Duo name="pin" size={19} />
                            State
                          </p>
                          <div className="chips">
                            {["", ...states].map((s) => (
                              <button key={s} type="button" className="chip" aria-pressed={state === s} onClick={() => setState(s)}>
                                {s || "All"}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                      {entities.length > 1 && (
                        <div role="group" aria-labelledby="biz-filter-type">
                          <p id="biz-filter-type">
                            <Duo name="case" size={19} />
                            Type
                          </p>
                          <div className="chips">
                            {["", ...entities].map((t) => (
                              <button key={t} type="button" className="chip" aria-pressed={entity === t} onClick={() => setEntity(t)}>
                                {t || "All"}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
              {addHref && (
                <a className="masthead-add" href={addHref}>
                  <Duo name="plus" size={20} stroke={2.4} />
                  Add in Accountant Genie
                </a>
              )}
            </div>
          )}
        </div>

        {rows.length > 0 && (
          <div ref={pipe} className="pipe" role="group" aria-label="Filter by payroll status">
            {tiles.map((t, i) => {
              const on = stage === t.key;
              return (
                <span key={t.key} className="pipe-slot">
                  {i > 1 && (
                    <span className="pipe-sep" aria-hidden="true">
                      <Duo name="next" size={16} stroke={2.2} />
                    </span>
                  )}
                  <button type="button" className={`pipe-tile${t.n ? "" : " empty"}`} aria-pressed={on} onClick={() => setStage(on ? "all" : t.key)}>
                    <span className={`pipe-ic tone-${t.tone}${t.n ? " live" : ""}`} aria-hidden="true">
                      <Duo name={t.icon} size={27} />
                    </span>
                    <span className="pipe-txt">
                      <b className="pipe-n num">{t.n}</b>
                      <span className="pipe-label">{t.label}</span>
                    </span>
                  </button>
                </span>
              );
            })}
          </div>
        )}
      </section>

      <div className="dir-notices">{notices}</div>

      {rows.length > 0 ? (
        <section className="dir-table" aria-label="Businesses">
          <div className="dir-bar">
            <h2 className="dir-count" role="status">
              <b className="num">{shown.length}</b> {narrowed && shown.length !== rows.length ? `of ${rows.length} ` : ""}
              {(narrowed ? rows.length : shown.length) === 1 ? "business" : "businesses"}
            </h2>
            <div className="dir-tools">
              {sync && <SyncStatus at={sync.at} refresh={sync.refresh} say={say} />}
              <div className="seg" role="group" aria-label="Show businesses as">
                <button type="button" aria-pressed={view === "cards"} onClick={() => saveView("cards")}>
                  <Duo name="grid" size={20} />
                  Cards
                </button>
                <button type="button" aria-pressed={view === "list"} onClick={() => saveView("list")}>
                  <Duo name="list" size={20} />
                  List
                </button>
              </div>
            </div>
          </div>
          {chips.length > 0 && (
            <div className="dir-filters" role="group" aria-label="Filters in use">
              <span>Showing</span>
              {chips.map((c) => (
                <button key={c.key} type="button" className="fchip" aria-label={`Remove the filter ${c.label}`} onClick={c.clear}>
                  {c.label}
                  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true">
                    <path d="m3.5 3.5 7 7m0-7-7 7" />
                  </svg>
                </button>
              ))}
              {chips.length > 1 && (
                <button type="button" className="fclear" onClick={reset}>
                  Clear all
                </button>
              )}
            </div>
          )}

          {shown.length === 0 ? (
            <div className="biz-empty">
              <b>{q ? `No business matches “${query.trim()}”.` : stage === "all" ? "No business matches these filters." : STAGE_EMPTY[stage][0]}</b>
              {!q && stage !== "all" && <span>{STAGE_EMPTY[stage][1]}</span>}
              <button type="button" onClick={reset}>
                Show all businesses
              </button>
            </div>
          ) : view === "list" ? (
            <BusinessRows rows={sorted(shown, listSort)} showFirm={showFirm} sort={listSort} onSort={sortBy} />
          ) : (
            <>
              {live.length > 0 && (
                <>
                  <h3 className="biz-group">
                    <Duo name="draft" size={22} />
                    In progress <span className="num">{live.length}</span>
                  </h3>
                  <ul className="bgrid">
                    {liveShown.map((r) => (
                      <GridCard key={r.id} row={r} showFirm={showFirm} open={pop === r.id} onMenu={setPop} />
                    ))}
                  </ul>
                  {!q && <ShowAll open={all.live} total={live.length} limit={LIVE_LIMIT} group="businesses in progress" onToggle={() => setAll((a) => ({ ...a, live: !a.live }))} />}
                </>
              )}
              {(idle.length > 0 || addCard) && (
                <div className="biz-group idle">
                  <h3>
                    <Duo name="sliders" size={22} />
                    Not set up <span className="num">{idle.length}</span>
                  </h3>
                  {idle.length > 1 && <small className="biz-drag-hint">Drag a card to put it where you want it</small>}
                  {order.length > 0 && (
                    <button
                      type="button"
                      className="fclear"
                      onClick={() => {
                        saveOrder(null);
                        say("Back in A to Z order");
                      }}
                    >
                      Reset order
                    </button>
                  )}
                </div>
              )}
              {(idle.length > 0 || addCard) && (
                <ul
                  className="bgrid"
                  onDragOver={(e) => {
                    if (drag) e.preventDefault();
                  }}
                  onDrop={(e) => {
                    if (!drag) return;
                    e.preventDefault();
                    saveOrder(drag.ids);
                    endDrag();
                  }}
                >
                  {idleShown.map((r, i) => (
                    <GridCard key={r.id} row={r} showFirm={showFirm} open={pop === r.id} onMenu={setPop} sort={sortFor(r, i)} />
                  ))}
                  {addCard && addHref && idleShown.length === idle.length && (
                    <li>
                      <a className="bcard-add" href={addHref}>
                        <i aria-hidden="true">
                          <Duo name="plus" size={28} stroke={2.2} />
                        </i>
                        <b>Add a business</b>
                        <span>Opens Accountant Genie</span>
                      </a>
                    </li>
                  )}
                </ul>
              )}
              {!q && <ShowAll open={all.idle} total={idle.length} limit={IDLE_LIMIT} group="businesses not set up" onToggle={() => setAll((a) => ({ ...a, idle: !a.idle }))} />}
            </>
          )}
        </section>
      ) : (
        <section className="dir-table">
          <div className="biz-empty">
            <b>No businesses here yet.</b>
            <span>{emptyText}</span>
          </div>
        </section>
      )}

      <p className="biz-foot">{foot}</p>

      {archived.length > 0 && (
        <details className="dir-table biz-archived">
          <summary className="biz-group idle">
            <svg className="chev" width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m5 3 4 4-4 4" />
            </svg>
            <h2>
              Archived in Accountant Genie <span className="num">{archived.length}</span>
            </h2>
            <small>Their payroll is kept and can be looked at, but not changed.</small>
          </summary>
          <BusinessRows rows={archived} showFirm={showFirm} />
        </details>
      )}

      <div className="biz-toast-slot" role="status">
        {toast && <div className="biz-toast">{toast}</div>}
      </div>
    </main>
  );
}
