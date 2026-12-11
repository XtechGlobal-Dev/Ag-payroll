"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { dayMonthYear, hours as showHours, missingNow, missingSheets, payDayFor, periodOf, SHEET_STAGES, sheetDates, weekdayDayMonth, type MissingSheet, type SheetPerson, type SheetRow, type SheetsPage as SheetsData, type SheetStage } from "@server/payroll";
import { timesheetAction } from "@/app/employee-actions";
import { Ask, Day, Dialog, Empty, Note, Pick, Problem, useOp } from "@/components/employees/tabs/kit";
import { RowMenu } from "@/components/leave/leave-kit";
import { Duo } from "@/components/ui/duo-icons";
import { Pager } from "@/components/ui/Pager";
import type { FormState } from "@/lib/form-state";
import { cutPage, PAGE_SIZES, type PageSize } from "@/lib/paging";
import { useToast } from "@/lib/use-toast";
import { Arrow, SheetFace, Stage, Tick } from "./sheet-parts";

type Tab = "all" | SheetStage | "missing";
const TABS: readonly (readonly [Tab, string])[] = [["all", "All"], ...SHEET_STAGES, ["missing", "Missing"]];
const SORTS = [["new", "Newest first"], ["old", "Oldest first"], ["first", "First name A–Z"], ["hours", "Most hours"], ["status", "Status"]] as const;
type Sort = (typeof SORTS)[number][0];
/** A timesheet's pill on the staff portal, by where it is. */
export const SHEET_PILL: Record<SheetStage, string> = { pending: "wait", draft: "draft", approved: "ok", declined: "bad", processed: "off" };
/** Sends one change to the timesheets (`timesheetAction`; a preview page passes its own). */
export type SheetOp = (op: string, data: unknown) => Promise<FormState & { id?: string }>;
type MenuItem = readonly [string, () => void];

const byName = new Intl.Collator("en", { sensitivity: "base", numeric: true });
/** One row: a timesheet, or (with no `row`) someone who has none for a pay period. */
interface Line {
  key: string;
  emp: string;
  name: string;
  photo: string;
  type: string;
  usual: number | null;
  freq: string;
  start: string;
  end: string;
  pay: string;
  row?: SheetRow;
}

/**
 * Timesheets (/o/[id]/timesheets; the user's design image, 2026-12-11): the stages as pills (All, Pending approval,
 * Draft, Approved, Declined, Processed, Missing), a search, the dates with an arrow either side that goes a pay
 * period at a time, and a sort; then everyone's, under their pay period. Create timesheet asks who and which pay
 * period, then opens it.
 */
export function SheetsPage({ companyId, page: data, today, canEdit, run }: { companyId: string; page: SheetsData; today: string; canEdit: boolean; run?: SheetOp }) {
  const base = `/o/${companyId}/timesheets`;
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("all");
  const [q, setQ] = useState("");
  const [freq, setFreq] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [sort, setSort] = useState<Sort>("new");
  const [at, setAt] = useState(1);
  const [per, setPer] = useState<PageSize>(PAGE_SIZES[0]);
  const [making, setMaking] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const [asking, setAsking] = useState<{ row: SheetRow; op: "delete" | "decline" } | null>(null);
  const search = useRef<HTMLInputElement>(null);
  const { say, node: toast } = useToast();
  const send: SheetOp = run ?? ((op, d) => timesheetAction(companyId, op, d));
  const op = useOp(async (name, d) => {
    const answer = await send(name, d);
    // a new one opens
    if (name === "create" && answer.id) router.push(`${base}/${answer.id}`);
    return answer;
  }, say);
  const create = (emp: string, start: string) => op.send("create", { emp, start });

  // "/" jumps to the search, as on the Employees page
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey || (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)))) return;
      e.preventDefault();
      search.current?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const freqs = [...new Set(data.people.map((p) => p.freq))];
  /** The calendar the arrows and Missing go by: the chosen frequency's, else one that people paid by the hour are on. */
  const calendarFor = (f: string) => {
    const of = data.calendars.map((c, i) => ({ c, i })).filter(({ c }) => !f || c.freq === f.toLowerCase());
    const on = (hourly: boolean) => of.find(({ i }) => data.people.some((p) => p.active && p.cal === i && (p.hourly || !hourly)));
    return (on(true) ?? on(false) ?? of[0])?.c ?? data.calendars[0];
  };
  /** This pay period when no dates are chosen, else `k` pay periods on from them. */
  const step = (k: number, start = from) => {
    const p = periodOf(calendarFor(freq), start || today, start ? k : 0);
    setFrom(p.start);
    setTo(p.end);
    setAt(1);
  };
  // Xero's date range list: the last 30 days, then this and the last pay period of each pay frequency
  const month30 = new Date(Date.parse(`${today}T00:00:00Z`) - 29 * 86_400_000).toISOString().slice(0, 10);
  const ranges = data.calendars.map((c) => {
    const word = { weekly: "week", fortnightly: "fortnight", monthly: "month" }[c.freq];
    return { name: c.name, list: ([0, -1] as const).map((k) => ({ ...periodOf(c, today, k), label: `${k ? "Last" : "This"} ${word}` })) };
  });
  const range = !from && !to ? "" : from === month30 && to === today ? "30" : ranges.some((g) => g.list.some((p) => p.start === from && p.end === to)) ? `${from}|${to}` : "custom";
  const pickRange = (v: string) => {
    if (v === "pick") return setChoosing(true);
    if (v === "custom") return;
    const [a, b] = v === "30" ? [month30, today] : v ? v.split("|") : ["", ""];
    setFrom(a);
    setTo(b);
    setAt(1);
  };
  const needle = q.trim().toLowerCase();
  const fits = (x: { name: string; freq: string }) => (!needle || x.name.toLowerCase().includes(needle)) && (!freq || x.freq === freq);
  const inDates = data.rows.filter((r) => (!from || r.end >= from) && (!to || r.start <= to) && fits(r));
  const count = (t: Tab) => inDates.filter((r) => t === "all" || r.stage === t).length;
  const rank = (s: SheetStage) => SHEET_STAGES.findIndex(([k]) => k === s);
  const order: Record<Sort, (a: SheetRow, b: SheetRow) => number> = {
    new: () => 0,
    old: (a, b) => a.start.localeCompare(b.start),
    first: (a, b) => byName.compare(a.first || a.last, b.first || b.last),
    hours: (a, b) => b.hours - a.hours,
    status: (a, b) => rank(a.stage) - rank(b.stage),
  };
  const rows = inDates.filter((r) => tab === "all" || r.stage === tab).sort((a, b) => order[sort](a, b) || b.start.localeCompare(a.start) || a.end.localeCompare(b.end) || a.freq.localeCompare(b.freq) || byName.compare(a.name, b.name));
  // with no dates chosen, Missing is about the pay period everyone is in now
  const missing: MissingSheet[] | null = from && to ? (missingSheets(data, from, to)?.map((who) => ({ who, start: from, end: to, pay: payDayFor(data, who, from) })) ?? null) : from || to ? null : missingNow(data, today);
  const lost = missing?.filter((m) => fits(m.who)) ?? [];
  const total = tab === "missing" ? lost.length : rows.length;
  const cut = cutPage(total, at, per);
  const narrowed = !!(needle || freq || from || to);
  const lines: Line[] =
    tab === "missing"
      ? lost.slice(cut.from, cut.to).map(({ who, start, end, pay }) => ({ key: `${who.id}${start}`, emp: who.id, name: who.name, photo: who.photo, type: who.type, usual: who.usual, freq: who.freq, start, end, pay }))
      : rows.slice(cut.from, cut.to).map((r) => ({ key: r.id, emp: r.emp, name: r.name, photo: r.photo, type: r.type, usual: r.usual, freq: r.freq, start: r.start, end: r.end, pay: r.pay, row: r }));
  // sorted by date they are under their pay period; any other way there is one list, and each row says its dates
  const byDate = tab === "missing" || sort === "new" || sort === "old";
  const groups: { key: string; start: string; end: string; pay: string; freq: string; lines: Line[] }[] = [];
  for (const l of lines) {
    const key = byDate ? `${l.start}|${l.end}|${l.freq}` : "all";
    const g = groups.find((x) => x.key === key);
    if (g) g.lines.push(l);
    else groups.push({ key, start: byDate ? l.start : "", end: l.end, pay: l.pay, freq: l.freq, lines: [l] });
  }
  const clear = () => {
    setQ("");
    setFreq("");
    setFrom("");
    setTo("");
    setAt(1);
  };
  const menuOf = (r: SheetRow): MenuItem[] => {
    const open = () => router.push(`${base}/${r.id}`);
    if (!canEdit || r.stage === "processed") return [["View", open]];
    const out: MenuItem[] = [[r.stage === "approved" ? "View" : "Edit", open]];
    if (r.stage === "pending") out.push(["Decline", () => setAsking({ row: r, op: "decline" })]);
    if (r.stage === "approved" || r.stage === "declined") out.push(["Change back to draft", () => op.send("draft", { id: r.id })]);
    out.push(["Delete", () => setAsking({ row: r, op: "delete" })]);
    return out;
  };

  return (
    <div className="emps lt tsl">
      <header className="tsl-head">
        <div>
          <h2 id="ts-title">Timesheets</h2>
          <p>Check and approve hours before each pay run.</p>
        </div>
        {canEdit && data.people.length > 0 && (
          <button type="button" className="bbtn primary" onClick={() => setMaking(true)}>
            <Duo name="plus" size={16} stroke={2.2} />
            Create timesheet
          </button>
        )}
      </header>
      <section className="emp-panel" aria-labelledby="ts-title" aria-busy={op.busy}>
        <div className="tsl-tools">
          <div className="lv-chips" role="group" aria-label="Status">
            {TABS.map(([k, label]) => (
              <button key={k} type="button" aria-pressed={tab === k} onClick={() => (setTab(k), setAt(1))}>
                {label}
                <span className="num">{k === "missing" ? lost.length : count(k)}</span>
              </button>
            ))}
          </div>
          <div className="tsl-find">
            <div className="dir-search emp-find">
              <Duo name="search" size={18} line />
              <input ref={search} type="search" value={q} onChange={(e) => (setQ(e.target.value), setAt(1))} aria-label="Search timesheets" placeholder="Search by employee name" />
            </div>
            <span className="tsl-dates">
              <button type="button" className="lt-step" aria-label="Previous pay period" title="Previous pay period" onClick={() => step(-1)}>
                <Arrow back />
              </button>
              <select className="inv-input inv-select" aria-label="Dates" value={range} onChange={(e) => pickRange(e.target.value)}>
                <option value="">All dates</option>
                <option value="30">Last 30 days</option>
                {ranges.map((g) => (
                  <optgroup key={g.name} label={g.name}>
                    {g.list.map((p) => (
                      <option key={p.label} value={`${p.start}|${p.end}`}>
                        {p.label}
                      </option>
                    ))}
                  </optgroup>
                ))}
                {range === "custom" && <option value="custom">{from && to ? sheetDates(from, to) : from ? `From ${dayMonthYear(from)}` : `Up to ${dayMonthYear(to)}`}</option>}
                <option value="pick">Choose dates…</option>
              </select>
              <button type="button" className="lt-step" aria-label="Next pay period" title="Next pay period" onClick={() => step(1)}>
                <Arrow />
              </button>
            </span>
            {freqs.length > 1 && (
              <select className="inv-input inv-select" aria-label="Pay frequency" value={freq} onChange={(e) => (setFreq(e.target.value), setAt(1))}>
                <option value="">All pay frequencies</option>
                {freqs.map((f) => (
                  <option key={f}>{f}</option>
                ))}
              </select>
            )}
            <select className="inv-input inv-select tsl-sort" aria-label="Sort by" value={sort} disabled={tab === "missing"} onChange={(e) => setSort(e.target.value as Sort)}>
              {SORTS.map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {!making && !asking && op.error && (
          <div className="tsl-problem">
            <Problem error={op.error} />
          </div>
        )}
        {total > 0 ? (
          <div className="tsl-body">
            <table className="tsl-table">
              <thead>
                <tr>
                  <th scope="col">Employee</th>
                  <th scope="col" className="c-stat">
                    Status
                  </th>
                  <th scope="col">Hours</th>
                  <th scope="col" className="c-do">
                    {tab === "pending" && canEdit && total > 1 && !narrowed ? (
                      <button type="button" className="tsl-all" disabled={op.busy} onClick={() => op.send("approve-all", {})}>
                        Approve all
                      </button>
                    ) : (
                      <span className="sr">What to do</span>
                    )}
                  </th>
                </tr>
              </thead>
              {groups.map((g) => (
                <tbody key={g.key}>
                  {g.start && (
                    <tr className="tsl-group">
                      <th scope="rowgroup" colSpan={4}>
                        <b>{sheetDates(g.start, g.end)}</b>
                        <span>
                          {g.pay && `Pay day ${weekdayDayMonth(g.pay)} ${g.pay.slice(0, 4)}`}
                          {freqs.length > 1 && `${g.pay ? ", " : ""}${g.freq.toLowerCase()}`}
                        </span>
                        {g.start <= today && today <= g.end && <em>This pay period</em>}
                      </th>
                    </tr>
                  )}
                  {g.lines.map((l) => (
                    <tr key={l.key}>
                      <td className="c-who">
                        <span className="tsl-who">
                          <SheetFace id={l.emp} name={l.name} photo={l.photo} />
                          <span>
                            {l.row ? <Link href={`${base}/${l.row.id}`}>{l.name}</Link> : <b>{l.name}</b>}
                            <small>{g.start ? l.type : `${l.type}, ${sheetDates(l.start, l.end)}`}</small>
                          </span>
                        </span>
                      </td>
                      <td className="c-stat">
                        <Stage stage={l.row ? l.row.stage : "missing"} />
                      </td>
                      <td className="c-hours">
                        <b className="num">{showHours(l.row?.hours ?? 0)} h</b>
                        <span>{l.usual === null ? `${l.type}, no usual hours` : `of ${showHours(l.usual)} h usual`}</span>
                      </td>
                      <td className="c-do">
                        <div>
                          {canEdit && l.row?.stage === "pending" && (
                            <button type="button" className="bbtn soft tsl-ok" disabled={op.busy} onClick={() => op.send("approve", { id: l.row!.id })}>
                              <Tick />
                              Approve
                            </button>
                          )}
                          {l.row ? (
                            <RowMenu label={`More for ${l.name}, ${sheetDates(l.start, l.end)}`} items={menuOf(l.row)} />
                          ) : (
                            canEdit && (
                              <button type="button" className="bbtn soft tsl-ok" disabled={op.busy} onClick={() => create(l.emp, l.start)}>
                                <Duo name="plus" size={15} stroke={2.2} />
                                Create timesheet
                              </button>
                            )
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              ))}
            </table>
          </div>
        ) : (
          <div className="lt-body none">
            {tab === "missing" ? (
              missing === null ? (
                <Empty icon={<Duo name="cal" size={26} />} title="No pay period match for these dates" text="To check for missing timesheets, you'll need the exact pay period start and end date.">
                  <button type="button" className="bbtn" onClick={() => step(0, "")}>
                    Show this pay period
                  </button>
                </Empty>
              ) : missing.length ? (
                <Empty title="Nothing matches" text="Change the search or the filters." />
              ) : (
                <Empty icon={<Duo name="check" size={26} />} title="No timesheets are missing" text={from ? `Everyone paid by the hour has one for ${sheetDates(from, to)}.` : "Everyone paid by the hour has one for this pay period."} />
              )
            ) : narrowed || tab !== "all" ? (
              <Empty title={narrowed ? "Nothing matches" : "No timesheets here"} text={narrowed ? "Change the search, the dates or the filters." : "Timesheets appear here when they reach this stage."}>
                {narrowed && (
                  <button type="button" className="bbtn" onClick={clear}>
                    Clear filters
                  </button>
                )}
              </Empty>
            ) : data.people.length ? (
              <Empty icon={<Duo name="clock" size={26} />} title="No timesheets yet" text="Record the hours someone worked each day. Once approved, they go into their pay by themselves.">
                {canEdit && (
                  <button type="button" className="bbtn primary" onClick={() => setMaking(true)}>
                    Create timesheet
                  </button>
                )}
              </Empty>
            ) : (
              <Empty icon={<Duo name="users" size={26} />} title="No employees yet" text="Timesheets are kept for each employee.">
                <Link className="bbtn" href={`/o/${companyId}/employees`}>
                  Go to Employees
                </Link>
              </Empty>
            )}
          </div>
        )}
        {total > 0 ? (
          <Pager stop="" total={total} cut={cut} per={per} nouns={tab === "missing" ? ["employee", "employees"] : ["timesheet", "timesheets"]} onPage={setAt} onPer={(n) => (setPer(n), setAt(1))} />
        ) : (
          <p className="emp-foot">Showing 0 {tab === "missing" ? "employees" : "timesheets"}</p>
        )}
      </section>

      {choosing && <DatesDialog from={from} to={to} today={today} onChoose={(a, b) => (setFrom(a), setTo(b), setAt(1), setChoosing(false))} onClose={() => setChoosing(false)} />}
      {making && <CreateDialog people={data.people} rows={data.rows} busy={op.busy} error={op.error} onCreate={create} onClose={() => (op.clear(), setMaking(false))} />}
      {asking && (
        <Ask
          title={asking.op === "delete" ? "Delete this timesheet?" : "Decline this timesheet?"}
          text={`${asking.row.name}: ${sheetDates(asking.row.start, asking.row.end)}, ${showHours(asking.row.hours)} hours.${asking.op === "delete" && asking.row.stage === "approved" ? " Its hours come out of the open pay run." : ""}`}
          yes={asking.op === "delete" ? (op.busy ? "Deleting…" : "Delete") : op.busy ? "Declining…" : "Decline"}
          busy={op.busy}
          error={op.error}
          onYes={() => op.send(asking.op, { id: asking.row.id }, () => setAsking(null))}
          onClose={() => (op.clear(), setAsking(null))}
        />
      )}
      {toast}
    </div>
  );
}

/** Who it is for, then which of their pay periods. */
function CreateDialog({ people, rows, busy, error, onCreate, onClose }: { people: readonly SheetPerson[]; rows: readonly SheetRow[]; busy: boolean; error?: string; onCreate: (emp: string, start: string) => void; onClose: () => void }) {
  const [emp, setEmp] = useState("");
  const [start, setStart] = useState("");
  const person = people.find((p) => p.id === emp);
  const freeOf = (p: SheetPerson) => p.periods.filter((x) => !rows.some((r) => r.emp === p.id && r.start === x.start));
  const free = person ? freeOf(person) : [];
  const choose = (id: string) => {
    setEmp(id);
    const p = people.find((x) => x.id === id);
    setStart(p && freeOf(p).some((x) => x.start === p.period) ? p.period : "");
  };
  return (
    <Dialog
      title="Create timesheet"
      busy={busy}
      onClose={onClose}
      foot={
        <>
          <button type="button" className="bbtn" disabled={busy} onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="bbtn primary" disabled={busy || !emp || !start} onClick={() => onCreate(emp, start)}>
            {busy ? "Creating…" : "Next"}
          </button>
        </>
      }
    >
      <div className="et-form">
        <Problem error={error} />
        <Pick label="Employee" none="Choose an employee" options={people.filter((p) => p.active).map((p) => [p.id, p.name] as const)} value={emp} onChange={choose} />
        {person &&
          (free.length ? (
            <Pick label="Pay period" none="Choose a pay period" hint={`${person.name} is paid ${person.freq.toLowerCase()}`} options={free.map((p) => [p.start, sheetDates(p.start, p.end)] as const)} value={start} onChange={setStart} />
          ) : (
            <Note tone="warn">{person.name} already has a timesheet for each of the latest pay periods.</Note>
          ))}
      </div>
    </Dialog>
  );
}

/** "Choose dates…" in the list of dates: from any day to any other. */
function DatesDialog({ from, to, today, onChoose, onClose }: { from: string; to: string; today: string; onChoose: (from: string, to: string) => void; onClose: () => void }) {
  const [a, setA] = useState(from);
  const [b, setB] = useState(to);
  const wrong = !!a && !!b && a > b;
  return (
    <Dialog
      title="Choose dates"
      onClose={onClose}
      foot={
        <>
          <button type="button" className="bbtn" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="bbtn primary" disabled={wrong || (!a && !b)} onClick={() => onChoose(a, b)}>
            Show timesheets
          </button>
        </>
      }
    >
      <div className="et-form">
        <Day label="From" value={a} onChange={setA} today={today} max={b || undefined} />
        <Day label="To" value={b} onChange={setB} today={today} min={a || undefined} error={wrong ? ["Choose a day after the first one."] : undefined} />
      </div>
    </Dialog>
  );
}
