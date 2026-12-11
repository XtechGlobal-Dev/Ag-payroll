"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { money, r2 } from "@server/payroll";
import { Face } from "@/components/leave/leave-kit";
import { dash, MenuButton, type MenuItem, whenText } from "./parts";

export interface RunTableRow {
  id: string;
  first: string;
  last: string;
  name: string;
  photo: string;
  group: string;
  /** When their pay was last typed in (ISO); "" for not since it was generated. */
  edited: string;
  earn: number;
  tax: number;
  sup: number;
  net: number;
  /** In the run (the draft's ticks). */
  on?: boolean;
  /** Nothing is paid on it (the draft's "Exclude all empty payslips"). */
  empty?: boolean;
  /** Something about their pay needs a look. */
  warn?: string;
  /** The Payslips column. */
  slip?: ReactNode;
}
type Key = "first" | "last" | "group" | "edited" | "earn" | "tax" | "sup" | "net" | "on";

const HEADS: readonly (readonly [Key, string])[] = [["first", "First name"], ["last", "Last name"], ["group", "Employee group"], ["edited", "Last edited"], ["earn", "Earnings"], ["tax", "Tax"], ["sup", "Super"], ["net", "Net pay"]];
const FIGURE = new Set<Key>(["earn", "tax", "sup", "net"]);
/** Left out on a phone. */
const MORE = new Set<Key>(["group", "edited", "earn", "tax", "sup"]);

/** Everyone in a pay run, a line each (2026-12-11, from Xero's pay run page). A heading sorts; a press on a row opens that payslip. */
export function RunTable({ rows, href, onOpen, include, slips }: {
  rows: readonly RunTableRow[];
  /** Where a row's payslip is; `onOpen` in its place when it is on this same page. */
  href?: (id: string) => string;
  onOpen?: (id: string) => void;
  /** The draft's "Included" ticks. */
  include?: { set: (ids: readonly string[], on: boolean) => void; disabled: boolean };
  /** There is a Payslips column. */
  slips?: boolean;
}) {
  const [sort, setSort] = useState<{ key: Key; down: boolean }>({ key: "first", down: false });
  const value = (r: RunTableRow) => (sort.key === "on" ? (r.on ? 0 : 1) : sort.key === "first" ? r.name : sort.key === "last" ? `${r.last} ${r.first}` : r[sort.key]);
  const list = [...rows].sort((a, b) => {
    const [x, y] = [value(a), value(b)];
    const n = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y));
    return (sort.down ? -n : n) || a.name.localeCompare(b.name);
  });
  const on = rows.filter((r) => r.on !== false);
  const sum = (k: "earn" | "tax" | "sup" | "net") => money(r2(on.reduce((n, r) => n + r[k], 0)));
  const menu: MenuItem[] = include
    ? [
        { text: "Include all", go: () => include.set(rows.map((r) => r.id), true) },
        { text: "Exclude all", go: () => include.set(rows.map((r) => r.id), false) },
        { text: "Exclude all empty payslips", go: () => include.set(rows.filter((r) => r.on && r.empty).map((r) => r.id), false) },
        { text: "Sort by included", go: () => setSort({ key: "on", down: false }) },
        { text: "Sort by excluded", go: () => setSort({ key: "on", down: true }) },
      ]
    : [];
  return (
    <div className="et-scroll pr-scroll prx-scroll">
      <table className="et-table et-click pr-table prx-table">
        <thead>
          <tr>
            {include && (
              <th scope="col" className="c-inc">
                <MenuButton label="Included" items={menu} className="prx-th" left disabled={include.disabled} />
              </th>
            )}
            {HEADS.map(([k, label]) => (
              <th key={k} scope="col" className={[FIGURE.has(k) && "r", MORE.has(k) && "x-more"].filter(Boolean).join(" ") || undefined} aria-sort={sort.key === k ? (sort.down ? "descending" : "ascending") : undefined}>
                <button type="button" onClick={() => setSort({ key: k, down: sort.key === k && !sort.down })}>
                  {label}
                  <span className="prx-arrow" aria-hidden="true">
                    {sort.key === k ? (sort.down ? "↓" : "↑") : ""}
                  </span>
                </button>
              </th>
            ))}
            {slips && <th scope="col" className="x-more">Payslip</th>}
          </tr>
        </thead>
        <tbody>
          {list.map((r) => {
            const off = r.on === false;
            const none = off ? <span className="emp-none">–</span> : null;
            const name = (
              <>
                <Face name={r.name} photo={r.photo} />
                {r.first}
              </>
            );
            return (
              <tr key={r.id} className={off ? "off" : undefined} onClick={(ev) => !off && onOpen && !(ev.target as HTMLElement).closest("button, a, input, label") && onOpen(r.id)}>
                {include && (
                  <td className="c-inc">
                    <input type="checkbox" aria-label={`Include ${r.name}`} checked={!off} disabled={include.disabled} onChange={(ev) => include.set([r.id], ev.target.checked)} />
                  </td>
                )}
                <td>
                  <span className="pr-who">
                    {off ? (
                      name
                    ) : href ? (
                      <Link href={href(r.id)} aria-label={`Open ${r.name}'s payslip`}>
                        {name}
                      </Link>
                    ) : (
                      <button type="button" className="et-open" aria-label={`Open ${r.name}'s payslip`} onClick={() => onOpen?.(r.id)}>
                        {name}
                      </button>
                    )}
                  </span>
                </td>
                <td>
                  <b className="prx-last">{dash(r.last)}</b>
                  {!off && r.warn && (
                    <small className="prx-warn" title={r.warn}>
                      Needs a look
                    </small>
                  )}
                </td>
                <td className="x-more">{dash(r.group)}</td>
                <td className="prx-when x-more">{r.edited ? whenText(r.edited) : "–"}</td>
                <td className="r num x-more">{none ?? money(r.earn)}</td>
                <td className="r num x-more">{none ?? money(r.tax)}</td>
                <td className="r num x-more">{none ?? money(r.sup)}</td>
                <td className="r num">{none ?? <b>{money(r.net)}</b>}</td>
                {slips && <td className="x-more">{r.slip}</td>}
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={(include ? 1 : 0) + 2}>Total</td>
            <td className="x-more" />
            <td className="x-more" />
            <td className="r num x-more">{sum("earn")}</td>
            <td className="r num x-more">{sum("tax")}</td>
            <td className="r num x-more">{sum("sup")}</td>
            <td className="r num">{sum("net")}</td>
            {slips && <td className="x-more" />}
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
