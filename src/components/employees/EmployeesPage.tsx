"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { dayMonthYear, initials, INVITE_STATUS_LABEL, TODO_FIELD, TODO_PILL, todoNote, type EmployeeTodo, type InviteRow, type PayCycle, type Roster } from "@server/payroll";
import { EditEmployeeDialog } from "@/components/employees/AddEmployeeDialog";
import { NewEmployeeButton } from "@/components/employees/NewEmployeeButton";
import { PayRatesDialog } from "@/components/employees/PayRatesDialog";
import { Duo } from "@/components/ui/duo-icons";
import { announceToast, onOtherToast } from "@/lib/one-toast";

type Tab = "current" | "onboarding" | "past";
const TABS: readonly [Tab, string][] = [
  ["current", "Current"],
  ["onboarding", "Onboarding"],
  ["past", "Past"],
];
type SortKey = "first" | "last";
interface Sort {
  key: SortKey;
  down: boolean;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const readSort = (v: string | null): Sort => ({ key: v === "last" || v === "-last" ? "last" : "first", down: !!v?.startsWith("-") });
const byName = new Intl.Collator("en", { sensitivity: "base", numeric: true });

function sorted<T extends { first: string; last: string }>(rows: T[], sort: Sort): T[] {
  const other: SortKey = sort.key === "first" ? "last" : "first";
  const out = [...rows].sort((a, b) => byName.compare(a[sort.key], b[sort.key]) || byName.compare(a[other], b[other]));
  return sort.down ? out.reverse() : out;
}

/**
 * "Action required" for one employee: a single pill, as in the user's reference image (2026-12-09: "sab m sirf ye
 * aana chaiye", after a pill per missing thing put up to three in a row). Left out of pay runs; or "Update details"
 * when their file is missing something (it opens Update on the first missing field, and its note says what is
 * missing); or Ready. Shared by the list and the employee's own page.
 */
export function TodoPill({ active, todo, onOpen }: { active: boolean; todo: readonly EmployeeTodo[]; /** Opens Update on a field; absent for people who can only look. */ onOpen?: (field: string) => void }) {
  if (!active) return <span className="emp-pill off">Left out of pay runs</span>;
  if (!todo.length)
    return (
      <span className="emp-pill ok">
        <PillMark ok />
        Ready
      </span>
    );
  const note = todoNote(todo);
  const inner = (
    <>
      <PillMark ok={false} />
      {TODO_PILL}
      <span className="sr">. {note}</span>
    </>
  );
  return onOpen ? (
    <button type="button" className="emp-pill todo" title={note} onClick={() => onOpen(TODO_FIELD[todo[0]])}>
      {inner}
    </button>
  ) : (
    <span className="emp-pill todo" title={note}>
      {inner}
    </span>
  );
}

/** The round mark at the start of an "Action required" pill: a tick when ready, an exclamation mark when not. */
export function PillMark({ ok }: { ok: boolean }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="8" cy="8" r="8" fill="currentColor" />
      <path d={ok ? "M4.6 8.3l2.2 2.2 4.6-4.8" : "M8 4.3v4.4M8 11.4h.01"} fill="none" stroke="#fff" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const Tick = ({ done }: { done: boolean }) => (
  <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
    {done ? (
      <>
        <circle cx="8" cy="8" r="8" fill="#12a36d" />
        <path d="M4.6 8.3l2.2 2.2 4.6-4.8" fill="none" stroke="#fff" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
      </>
    ) : (
      <circle cx="8" cy="8" r="7.2" fill="#fff" stroke="#c5cfe6" strokeWidth="1.4" />
    )}
  </svg>
);

/** The Past tab's empty picture (the design's): three faint employee rows and a blue "left" badge. Decorative. */
function PastArt() {
  return (
    <div className="emp-past-art" aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <span key={i}>
          <i>
            <Duo name="person" size={13} />
          </i>
          <em />
          <em />
          <u />
        </span>
      ))}
      <b>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M10 4H6.5A1.5 1.5 0 0 0 5 5.5v13A1.5 1.5 0 0 0 6.5 20H10M15 8l4 4-4 4M19 12h-9" />
        </svg>
      </b>
    </div>
  );
}

/**
 * The Onboarding tab's "How would you like to add employees?" (the user's design image, 2026-12-09): three cards,
 * each a small picture of the way, its name, a line about it and its button. Self-onboard opens the invite page;
 * Add manually opens the New employee page; Bulk import opens the Import employees page (`ImportPage`).
 * The pictures are drawings with made-up names, hidden from screen readers.
 */
function AddEmployeesWays({ companyId }: { companyId: string }) {
  return (
    <div className="emp-how">
      <h3>How would you like to add employees?</h3>
      <div className="emp-ways">
        <article className="emp-way">
          <div className="emp-art" aria-hidden="true">
            <div className="art-phone">
              <i />
              <b>Hi James</b>
              <small>Add your payroll details</small>
              <span>
                Personal details <Tick done />
              </span>
              <span>
                Tax details <Tick done />
              </span>
              <span>
                Bank details <Tick done={false} />
              </span>
            </div>
          </div>
          <h4>Self-onboard</h4>
          <p>Employees fill in their own payroll details</p>
          <Link className="bbtn soft" href={`/o/${companyId}/employees/invite`}>
            Invite to self-onboard
          </Link>
        </article>

        <article className="emp-way">
          <div className="emp-art" aria-hidden="true">
            <div className="art-form">
              <b>
                <span className="emp-av green">OG</span>Odette Garrison
              </b>
              <span className="art-pair">
                <i>Odette</i>
                <i>Garrison</i>
              </span>
              <i className="on">ogg@madeup.email.com</i>
              <em>Save</em>
            </div>
          </div>
          <h4>Add manually</h4>
          <p>Fill in your employee&apos;s details yourself</p>
          <NewEmployeeButton companyId={companyId} label="Add manually" className="bbtn soft" plain />
        </article>

        <article className="emp-way">
          <div className="emp-art" aria-hidden="true">
            <div className="art-sheet">
              <b>
                <Duo name="sheet" size={15} line />
                employees.csv
              </b>
              {[
                ["First", "Last", "Pay"],
                ["James", "Lebron", "Fortnightly"],
                ["Odette", "Garrison", "Weekly"],
                ["Sally", "Martin", "Fortnightly"],
                ["Oliver", "Gray", "Weekly"],
              ].map((row, i) => (
                <span key={row[0]} className={i ? undefined : "head"}>
                  {row.map((cell) => (
                    <i key={cell}>{cell}</i>
                  ))}
                </span>
              ))}
            </div>
          </div>
          <h4>Bulk import</h4>
          <p>Import many employees at once</p>
          <Link className="bbtn soft" href={`/o/${companyId}/employees/import`}>
            Bulk import
          </Link>
        </article>
      </div>
    </div>
  );
}

/**
 * Employees on file for one business (/o/[id]/employees), laid out as the user's Employees design image
 * (2026-12-09; "keep it as the image, nothing different"): one table panel with the Current / Onboarding / Past
 * tabs, the search, Invite to staff portal, Update pay rates, the list and each employee's menu. A click anywhere
 * on a row opens that employee's own page (`EmployeeDetail`); the row's menu shows only on a file that still needs
 * a TFN or a super fund, with Update alone in it (user requests 2026-12-09). The image's strip
 * of four figures was removed (user request 2026-12-09). `companyId` is the business (Accountant Genie client id).
 *
 * The figures are real. A business has one pay frequency and pay date (its pay run settings), so everyone current
 * is paid at it. There are no employee groups ("None"). "Action required" is
 * what an employee's file is missing (TFN, super fund). Past is everyone left out of pay runs. Nobody is ever
 * onboarding and nobody can be invited, because there is no staff portal yet. View-only people get the list
 * without the controls that change it.
 *
 * The Past tab (a third design image, 2026-12-09) is "Past employees": the search only, no tick boxes, and the
 * columns First name, Last name, Email, Employee group, Pay frequency and Termination date (the day they were
 * left out of pay runs from this page, when that was recorded). With no one in it, a picture and "No past
 * employees"; its closing line always shows.
 *
 * The Onboarding tab (a second design image, 2026-12-09) is "Add employees": three ways to add someone
 * (`AddEmployeesWays`), with no search or buttons in the panel's head. People who can only look get the empty
 * list there instead.
 *
 * Once someone has been invited, the Onboarding tab is the list of invites instead (a fourth design image,
 * 2026-12-09): the search, then First name, Last name, Email, Invite sent, Due date and Status, and a row menu
 * with Review alone, which opens the invite as a New employee form (a click on the row does the same). No tick
 * boxes and no avatars. The three ways stay in the header's New employee menu. Status follows their
 * self-onboarding: "Waiting for details" until they send them from their private link, "Overdue" once the due
 * date has passed without them, then "Ready to review".
 */
export function EmployeesPage({
  companyId,
  roster,
  invites = [],
  cycle,
  canEdit = true,
}: {
  companyId: string;
  roster: Roster;
  /** People invited who are not on file yet (the Onboarding tab's list). */
  invites?: InviteRow[];
  cycle: PayCycle;
  canEdit?: boolean;
}) {
  const router = useRouter();
  // The tab, the search and the sort live in the address, so they survive a reload and Back.
  const params = useSearchParams();
  const tabParam = params.get("tab");
  const tab: Tab = tabParam === "onboarding" || tabParam === "past" ? tabParam : "current";
  const sort = readSort(params.get("sort"));
  const [query, setQuery] = useState(() => params.get("q") ?? "");
  /** The row whose menu is open, and whether it opens upwards (near the foot of the window). */
  const [menu, setMenu] = useState<{ id: string; up: boolean } | null>(null);
  const [picked, setPicked] = useState<ReadonlySet<string>>(() => new Set());
  /** The dialog that is open; `n` makes each opening a fresh form. */
  const [dialog, setDialog] = useState<{ kind: "edit"; id: string; focus?: string; n: number } | { kind: "rates"; ids: string[]; n: number } | null>(null);
  const [toast, setToast] = useState("");
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const search = useRef<HTMLInputElement>(null);
  const pickAll = useRef<HTMLInputElement>(null);
  const opened = useRef(0);

  const writeParams = (changes: Record<string, string>) => {
    const next = new URLSearchParams(window.location.search);
    for (const [name, value] of Object.entries(changes)) next.set(name, value);
    const qs = new URLSearchParams([...next].filter(([, value]) => value)).toString();
    window.history.replaceState(null, "", qs ? `?${qs}` : window.location.pathname);
  };
  const toastOwner = useRef({});
  const say = (msg: string, ms = 3500) => {
    announceToast(toastOwner.current);
    setToast(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), ms);
  };
  useEffect(() => () => clearTimeout(toastTimer.current), []);
  // a header button's note (End of year reports) takes this one's place, so the two never overlap
  useEffect(() => onOtherToast(toastOwner.current, () => setToast("")), []);
  // back from an employee's own page after Delete (`?deleted=1`) or from a deleted invite (`?removed=1`): say
  // so once, and tidy the address
  useEffect(() => {
    const at = new URLSearchParams(window.location.search);
    if (at.get("deleted") === "1") say("The employee is deleted.");
    else if (at.get("removed") === "1") say("The invite is deleted.");
    else return;
    writeParams({ deleted: "", removed: "" });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the page opens
  }, []);

  // "/" jumps to the search, as on the businesses page.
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

  // A row's menu closes on a press outside it and on Escape (focus goes back to its button).
  useEffect(() => {
    if (!menu) return;
    const onDown = (e: PointerEvent) => {
      if (!(e.target as Element | null)?.closest?.("[data-emp-menu]")) setMenu(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      document.querySelector<HTMLElement>('.emp-more[aria-expanded="true"]')?.focus();
      setMenu(null);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [menu]);

  // The search text follows into the address a moment after typing stops.
  useEffect(() => {
    const text = query.trim();
    const t = setTimeout(() => {
      if ((new URLSearchParams(window.location.search).get("q") ?? "") !== text) writeParams({ q: text });
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- writeParams only reads the address
  }, [query]);

  const current = roster.all.filter((e) => e.active);
  const past = roster.all.filter((e) => !e.active);
  const shown = tab === "current" ? current : tab === "past" ? past : [];
  const q = query.trim().toLowerCase();
  const rows = sorted(q ? shown.filter((e) => `${e.name} ${e.email}`.toLowerCase().includes(q)) : shown, sort);
  const chosen = rows.filter((e) => picked.has(e.id));
  /** The Onboarding tab's list: the invites, searched and sorted like the employees. */
  const invited = sorted(q ? invites.filter((v) => `${v.name} ${v.email}`.toLowerCase().includes(q)) : invites, sort);

  useEffect(() => {
    if (pickAll.current) pickAll.current.indeterminate = chosen.length > 0 && chosen.length < rows.length;
  }, [chosen.length, rows.length]);

  const openTab = (v: Tab) => {
    setPicked(new Set());
    writeParams({ tab: v === "current" ? "" : v });
  };
  const sortBy = (key: SortKey) => writeParams({ sort: sort.key === key ? (sort.down ? (key === "first" ? "" : key) : `-${key}`) : key === "first" ? "" : key });
  const reset = () => {
    setQuery("");
    writeParams({ q: "" });
  };
  const pick = (id: string, on: boolean) =>
    setPicked((cur) => {
      const next = new Set(cur);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  const pageOf = (id: string) => `/o/${companyId}/employees/${encodeURIComponent(id)}`;
  /** An invite's Review page. */
  const reviewOf = (id: string) => `/o/${companyId}/employees/onboarding/${encodeURIComponent(id)}`;
  /**
   * A click anywhere on a row opens that employee's own page (user request 2026-12-09), except on the row's own
   * controls (the tick box, an "Action required" pill, the menu) and while text in it is being selected.
   */
  const openRow = (ev: React.MouseEvent<HTMLTableRowElement>, href: string) => {
    if (ev.defaultPrevented || ev.button !== 0) return;
    if ((ev.target as Element).closest("a, button, input, label, .c-pick, [data-emp-menu]")) return;
    if (window.getSelection()?.toString()) return;
    if (ev.ctrlKey || ev.metaKey) window.open(href, "_blank", "noopener");
    else router.push(href);
  };
  const openEdit = (id: string, focus?: string) => {
    setMenu(null);
    setDialog({ kind: "edit", id, focus, n: ++opened.current });
  };
  /** The employees ticked, or everyone listed when none is. */
  const openRates = () => {
    const list = chosen.length ? chosen : rows;
    if (list.length) setDialog({ kind: "rates", ids: list.map((e) => e.id), n: ++opened.current });
  };
  const saved = (notice: string) => {
    setDialog(null);
    setPicked(new Set());
    say(notice);
  };
  const toggleMenu = (id: string, button: HTMLElement) => setMenu(menu?.id === id ? null : { id, up: window.innerHeight - button.getBoundingClientRect().bottom < 190 });

  const editing = dialog?.kind === "edit" ? roster.all.find((e) => e.id === dialog.id) : undefined;
  const editFocus = dialog?.kind === "edit" ? dialog.focus : undefined;
  const rating = dialog?.kind === "rates" ? roster.all.filter((e) => dialog.ids.includes(e.id)) : [];
  const pastTab = tab === "past";
  /** Tick boxes are for Update pay rates, which the Past tab doesn't have. */
  const ticks = canEdit && !pastTab;
  const onboard = tab === "onboarding";
  /** The Onboarding tab with nobody invited, for someone who can add people: the three ways to add them, not a list. */
  const adding = onboard && canEdit && !invites.length;
  /** The Onboarding tab as the list of invites. */
  const listing = onboard && !adding;
  /** What the open tab lists, before and after the search. */
  const total = listing ? invites.length : shown.length;
  const count = listing ? invited.length : rows.length;

  const sortHead = (key: SortKey, label: string) => {
    const on = sort.key === key;
    return (
      <th scope="col" className={key === "first" ? "c-first" : "c-last"} aria-sort={on ? (sort.down ? "descending" : "ascending") : undefined}>
        <button type="button" className={on ? "on" : undefined} title={`Sort by ${label.toLowerCase()}`} onClick={() => sortBy(key)}>
          {label}
          {on && (
            <svg className={`emp-sort${sort.down ? " down" : ""}`} width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M2.5 7.75 6 4.25l3.5 3.5" />
            </svg>
          )}
        </button>
      </th>
    );
  };

  return (
    <div className="emps">
      <section className="emp-panel" aria-labelledby="emp-title">
        <div className="emp-bar">
          <h2 id="emp-title">{adding ? "Add employees" : listing ? "Onboarding employees" : pastTab ? "Past employees" : "All employees"}</h2>
          <div className="seg" role="group" aria-label="Employees">
            {TABS.map(([key, label]) => (
              <button key={key} type="button" aria-pressed={tab === key} onClick={() => openTab(key)}>
                {label}
              </button>
            ))}
          </div>
          {!adding && (
            <div className="dir-search emp-find">
              <Duo name="search" size={18} line />
              <input ref={search} type="search" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search employees" placeholder="Search name or email" />
            </div>
          )}
          {canEdit && !onboard && !pastTab && (
            <>
              <button type="button" className="bbtn" onClick={() => say("The staff portal isn't available yet, so no invitation was sent.")}>
                Invite to staff portal
              </button>
              <button type="button" className="bbtn" disabled={!rows.length} onClick={openRates}>
                Update pay rates
              </button>
            </>
          )}
        </div>

        {adding && <AddEmployeesWays companyId={companyId} />}

        {listing && (
          <table className="emp-table">
            <thead>
              <tr>
                {sortHead("first", "First name")}
                {sortHead("last", "Last name")}
                <th scope="col">Email</th>
                <th scope="col">Invite sent</th>
                <th scope="col">Due date</th>
                <th scope="col">Status</th>
                <th scope="col" className="c-more">
                  <span className="sr">More</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {invited.map((v) => {
                const open = menu?.id === v.id;
                return (
                  <tr key={v.id} className={canEdit ? undefined : "still"} onClick={canEdit ? (ev) => openRow(ev, reviewOf(v.id)) : undefined}>
                    <td className="c-first">
                      <span className="emp-first">
                        {canEdit ? (
                          <Link href={reviewOf(v.id)} className="emp-open" aria-label={`Review ${v.name}`}>
                            {v.first}
                            {v.last && <span className="emp-last-in"> {v.last}</span>}
                          </Link>
                        ) : (
                          <span>
                            {v.first}
                            {v.last && <span className="emp-last-in"> {v.last}</span>}
                          </span>
                        )}
                      </span>
                    </td>
                    <td className="c-last">{v.last}</td>
                    <td className="c-email" data-label="Email" title={v.email}>
                      {v.email}
                    </td>
                    <td data-label="Invite sent">{dayMonthYear(v.sentOn)}</td>
                    <td data-label="Due date">{dayMonthYear(v.due)}</td>
                    <td className="c-todo" data-label="Status">
                      <span className={`emp-pill plain ${v.status === "ready" ? "ok" : v.status === "overdue" ? "todo" : "off"}`}>{INVITE_STATUS_LABEL[v.status]}</span>
                    </td>
                    <td className="c-more" data-emp-menu={canEdit ? "" : undefined}>
                      {canEdit && (
                        <button type="button" className="emp-more" aria-label={`More for ${v.name}`} aria-haspopup="true" aria-expanded={open} onClick={(ev) => toggleMenu(v.id, ev.currentTarget)}>
                          <Duo name="dots" size={20} stroke={2.8} />
                        </button>
                      )}
                      {open && (
                        <div className={`emp-menu${menu?.up ? " up" : ""}`}>
                          {/* plain words, as the design image */}
                          <Link href={reviewOf(v.id)}>Review</Link>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}

        <table className="emp-table" hidden={onboard}>
          <thead>
            <tr>
              {ticks && (
                <th scope="col" className="c-pick">
                  <input
                    ref={pickAll}
                    type="checkbox"
                    aria-label="Select everyone listed"
                    disabled={!rows.length}
                    checked={rows.length > 0 && chosen.length === rows.length}
                    onChange={(e) => setPicked(e.target.checked ? new Set(rows.map((r) => r.id)) : new Set())}
                  />
                </th>
              )}
              {sortHead("first", "First name")}
              {sortHead("last", "Last name")}
              <th scope="col">Email</th>
              <th scope="col">Employee group</th>
              <th scope="col">Pay frequency</th>
              {pastTab ? (
                <th scope="col">Termination date</th>
              ) : (
                <>
                  <th scope="col">Next payment date</th>
                  <th scope="col">Action required</th>
                </>
              )}
              <th scope="col" className="c-more">
                <span className="sr">More</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((e, i) => {
              const on = picked.has(e.id);
              const open = menu?.id === e.id;
              // the menu is only for a file with something missing, and only updates it (user request 2026-12-09)
              const hasMenu = canEdit && e.active && e.todo.length > 0;
              return (
                <tr key={e.id} className={on ? "picked" : undefined} onClick={(ev) => openRow(ev, pageOf(e.id))}>
                  {ticks && (
                    <td className="c-pick">
                      <input type="checkbox" aria-label={`Select ${e.name}`} checked={on} onChange={(ev) => pick(e.id, ev.target.checked)} />
                    </td>
                  )}
                  <td className="c-first">
                    <span className="emp-first">
                      {e.photo ? (
                        // eslint-disable-next-line @next/next/no-img-element -- a small data URL from the pay run document
                        <img className="emp-av" src={e.photo} alt="" />
                      ) : (
                        <span className={`emp-av ${i % 2 ? "green" : "blue"}`} aria-hidden="true">
                          {initials(e.name)}
                        </span>
                      )}
                      {/* the row's link for the keyboard and screen readers; a click anywhere on the row does the same */}
                      <Link href={pageOf(e.id)} className="emp-open" aria-label={`Open ${e.name}`}>
                        {e.first}
                        {/* small screens show one name column: the last name joins the first */}
                        {e.last && <span className="emp-last-in"> {e.last}</span>}
                      </Link>
                    </span>
                  </td>
                  <td className="c-last">{e.last}</td>
                  <td className="c-email" data-label="Email" title={e.email || undefined}>
                    {e.email || <span className="emp-none">None</span>}
                  </td>
                  <td data-label="Employee group">
                    {e.group || <span className="emp-none">None</span>}
                  </td>
                  <td data-label="Pay frequency">{e.active ? cycle.freqLabel : <span className="emp-none">Not set</span>}</td>
                  {pastTab && <td data-label="Termination date">{e.leftOn ? dayMonthYear(e.leftOn) : <span className="emp-none">Not recorded</span>}</td>}
                  <td data-label="Next payment date" hidden={pastTab}>
                    {e.nextPay ? (
                      <span className="emp-two">
                        {dayMonthYear(e.nextPay)}
                        {cycle.daysLate > 0 && <small className="late">{plural(cycle.daysLate, "day", "days")} late</small>}
                      </span>
                    ) : (
                      <span className="emp-none">None yet</span>
                    )}
                  </td>
                  <td className="c-todo" data-label="Action required" hidden={pastTab}>
                    <span className="emp-pills">
                      <TodoPill active={e.active} todo={e.todo} onOpen={canEdit ? (field) => openEdit(e.id, field) : undefined} />
                    </span>
                  </td>
                  <td className="c-more" data-emp-menu={hasMenu ? "" : undefined}>
                    {hasMenu && (
                      <button type="button" className="emp-more" aria-label={`More for ${e.name}`} aria-haspopup="true" aria-expanded={open} onClick={(ev) => toggleMenu(e.id, ev.currentTarget)}>
                        <Duo name="dots" size={20} stroke={2.8} />
                      </button>
                    )}
                    {open && (
                      <div className={`emp-menu${menu?.up ? " up" : ""}`}>
                        {/* plain words, as the user's reference image; Update opens their details on what is missing */}
                        <button type="button" onClick={() => openEdit(e.id, TODO_FIELD[e.todo[0]])}>
                          Update
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        {/* nothing to list: said in the middle of the room under the column headings */}
        {!count && !adding && (
          <div className="biz-empty emp-void">
            {q && total ? (
              <>
                <b>No employees match.</b>
                <span>Check the spelling, or search by email.</span>
                <button type="button" onClick={reset}>
                  Clear the search
                </button>
              </>
            ) : pastTab ? (
              <>
                <PastArt />
                <b className="emp-past-title">No past employees</b>
                <span>Employees who no longer work here will show up on this page</span>
              </>
            ) : onboard ? (
              <>
                <b>No one is onboarding</b>
                <span>People invited to self-onboard show here until they are added.</span>
              </>
            ) : !roster.all.length ? (
              <>
                <b>No employees yet</b>
                <span>Add the first one to start this business&apos;s pay runs.</span>
                {canEdit && <NewEmployeeButton companyId={companyId} label="Add employee" className="bbtn primary emp-empty-add" />}
              </>
            ) : (
              <>
                <b>No current employees</b>
                <span>Everyone on file is left out of pay runs. They are under Past.</span>
              </>
            )}
          </div>
        )}

        {pastTab || (listing && count > 0) ? (
          <p className="emp-foot">
            <b>Showing {plural(count, "employee", "employees")}.</b>
          </p>
        ) : (
          rows.length > 0 &&
          !onboard && (
            <p className="emp-foot">
              <b>Showing {plural(rows.length, "employee", "employees")}.</b> Employees without an email address can&apos;t be invited to the staff portal. Add it in their profile.
            </p>
          )
        )}
      </section>

      {editing && createPortal(<EditEmployeeDialog key={dialog?.n} companyId={companyId} employee={editing} focus={editFocus} onClose={() => setDialog(null)} onSaved={saved} />, document.body)}
      {rating.length > 0 && createPortal(<PayRatesDialog key={dialog?.n} companyId={companyId} employees={rating} onClose={() => setDialog(null)} onSaved={saved} />, document.body)}
      <div className="biz-toast-slot" role="status">
        {toast && <div className="biz-toast">{toast}</div>}
      </div>
    </div>
  );
}
