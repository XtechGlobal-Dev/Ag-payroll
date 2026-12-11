"use client";

import { useState, useSyncExternalStore } from "react";
import { dayMonthYear, HISTORY_TYPES, type HistoryRow } from "@server/payroll";
import { Day, Empty, Pick } from "@/components/employees/tabs/kit";
import { Duo } from "@/components/ui/duo-icons";
import { Pager } from "@/components/ui/Pager";
import { saveCsv } from "@/lib/csv";
import { cutPage, PAGE_SIZES, type PageSize } from "@/lib/paging";

const NONE = { from: "", to: "", by: "", emp: "", type: "", q: "" };
type Filter = typeof NONE;
/** The time of a change, in the reader's own time zone. */
const timeOf = (at: string): string => new Date(at).toLocaleTimeString("en-AU", { hour: "numeric", minute: "2-digit" });
const never = () => () => {};

/** Payroll history (/o/[id]/history; 2026-12-11, from Xero's): every change across the business, newest first. */
export function HistoryPage({ rows, today }: { rows: readonly HistoryRow[]; today: string }) {
  const [f, setF] = useState<Filter>(NONE);
  const [at, setAt] = useState(1);
  const [per, setPer] = useState<PageSize>(PAGE_SIZES[1]);
  // a time is only known in the browser
  const here = useSyncExternalStore(never, () => true, () => false);
  const put = (part: Partial<Filter>) => (setF({ ...f, ...part }), setAt(1));
  const names = (k: "by" | "emp") => [...new Set(rows.map((r) => r[k]).filter(Boolean))].sort((a, b) => a.localeCompare(b)).map((x) => [x, x] as const);
  const types = HISTORY_TYPES.filter((t) => rows.some((r) => r.type === t)).map((t) => [t, t] as const);
  const q = f.q.trim().toLowerCase();
  const list = rows.filter(
    (r) =>
      (!f.from || r.on >= f.from) &&
      (!f.to || r.on <= f.to) &&
      (!f.by || r.by === f.by) &&
      (!f.emp || r.emp === f.emp) &&
      (!f.type || r.type === f.type) &&
      (!q || [r.by, r.emp, r.type, r.item, r.what, ...r.lines].join(" ").toLowerCase().includes(q)),
  );
  const cut = cutPage(list.length, at, per);
  const filtered = Object.values(f).some(Boolean);

  return (
    <div className="emps lt">
      <section className="emp-panel" aria-labelledby="hs-title">
        <div className="emp-bar">
          <h2 id="hs-title">Payroll history</h2>
          <span className="grow" />
          <button
            type="button"
            className="bbtn"
            disabled={!list.length}
            onClick={() => saveCsv(`payroll-history-${today}`, [["Date", "Time", "User", "Employee", "Type", "Item", "What changed", "Detail"], ...list.map((r) => [r.on, r.at ? timeOf(r.at) : "", r.by, r.emp, r.type, r.item, r.what, r.lines.join("; ")])])}
          >
            <Duo name="download" size={16} line />
            Export
          </button>
        </div>
        {rows.length > 0 && (
          <div className="prx-filter rp-ask rp-six" role="group" aria-label="Filter the history">
            <div>
              <Day label="From" value={f.from} onChange={(from) => put({ from })} today={today} max={f.to || undefined} />
              <Day label="To" value={f.to} onChange={(to) => put({ to })} today={today} min={f.from || undefined} />
              <Pick label="User" value={f.by} onChange={(by) => put({ by })} none="Anyone" options={names("by")} />
              <Pick label="Employee" value={f.emp} onChange={(emp) => put({ emp })} none="Any employee" options={names("emp")} />
              <Pick label="Type" value={f.type} onChange={(type) => put({ type })} none="Any type" options={types} />
              <label className="rp-find">
                <span>Search</span>
                <input className="inv-input" type="search" value={f.q} onChange={(ev) => put({ q: ev.target.value })} />
              </label>
            </div>
            {filtered && (
              <footer>
                <button type="button" className="lt-clear" onClick={() => (setF(NONE), setAt(1))}>
                  Clear filters
                </button>
              </footer>
            )}
          </div>
        )}
        {list.length ? (
          <>
            <div className="et-scroll">
              <table className="et-table rp-table rp-history">
                <thead>
                  <tr>
                    {["Date", "User", "Employee", "Type", "Item", "Detail"].map((h) => (
                      <th key={h} scope="col">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {list.slice(cut.from, cut.to).map((r, i) => (
                    <tr key={`${cut.from + i}`}>
                      <td className="num">
                        {dayMonthYear(r.on)}
                        {here && r.at && <small>{timeOf(r.at)}</small>}
                      </td>
                      <td>{r.by}</td>
                      <td>{r.emp || <span className="emp-none">–</span>}</td>
                      <td>{r.type}</td>
                      <td>{r.item}</td>
                      <td>
                        {r.what}
                        {r.lines.map((l, j) => (
                          <small key={j}>{l}</small>
                        ))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <span className="grow" />
            <Pager total={list.length} cut={cut} per={per} nouns={["change", "changes"]} onPage={setAt} onPer={(n) => (setPer(n), setAt(1))} />
          </>
        ) : (
          <>
            <div className="lt-body none">
              <Empty icon={<Duo name="history" size={26} line />} title={rows.length ? "No changes found" : "No changes yet"} text={rows.length ? "No change matches the filters." : "Changes to employees, leave, pay runs and settings appear here."} />
            </div>
            <p className="emp-foot">Showing 0 changes.</p>
          </>
        )}
      </section>
    </div>
  );
}
