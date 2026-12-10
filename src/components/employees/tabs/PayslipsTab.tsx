"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { dayMonthYear, formatAbn, hours, leaveDates, money, type EmployeeFile, type Payslip } from "@server/payroll";
import { Duo } from "@/components/ui/duo-icons";
import { Day, Dialog, Empty } from "./kit";

/** The business as it is written on a payslip. */
export interface Employer {
  name: string;
  abn: string | null;
}

const SIZES = [5, 10, 15, 30, 60] as const;

/** One payslip, as it is shown and printed. */
function Slip({ s, file, employer }: { s: Payslip; file: EmployeeFile; employer: Employer }) {
  return (
    <article className="et-slip">
      <header>
        <div>
          <h3>{employer.name}</h3>
          {employer.abn && <p>ABN {formatAbn(employer.abn)}</p>}
        </div>
        <div className="r">
          <b>Payslip</b>
          <p>Paid {dayMonthYear(s.pay)}</p>
        </div>
      </header>
      <dl>
        <div>
          <dt>Employee</dt>
          <dd>{file.entry.name}</dd>
        </div>
        <div>
          <dt>Pay period</dt>
          <dd>{leaveDates(s.start, s.end)}</dd>
        </div>
        <div>
          <dt>Employment</dt>
          <dd>{s.typeLabel}</dd>
        </div>
        <div>
          <dt>Classification</dt>
          <dd>{s.cls || "–"}</dd>
        </div>
      </dl>
      <table>
        <thead>
          <tr>
            <th scope="col">Earnings</th>
            <th scope="col">Hours</th>
            <th scope="col">Rate</th>
            <th scope="col">Amount</th>
          </tr>
        </thead>
        <tbody>
          {s.lines.map((l, i) => (
            <tr key={i}>
              <td>{l.l}</td>
              <td>{l.h ? hours(l.h) : ""}</td>
              <td>{l.h && l.rate ? money(l.rate, 4).replace(/0{1,2}$/, "") : ""}</td>
              <td>{money(l.amt)}</td>
            </tr>
          ))}
          <tr className="sum">
            <td colSpan={3}>Gross pay</td>
            <td>{money(s.gross)}</td>
          </tr>
          <tr>
            <td colSpan={3}>PAYG tax</td>
            <td>{money(-s.tax)}</td>
          </tr>
          <tr className="sum net">
            <td colSpan={3}>Net pay</td>
            <td>{money(s.net)}</td>
          </tr>
        </tbody>
      </table>
      <p className="et-slip-super">
        <span>
          Superannuation{s.fund ? `, ${s.fund}` : ", fund details pending"}
          {s.member && ` (member ${s.member})`}
        </span>
        <b>{money(s.sup)}</b>
      </p>
    </article>
  );
}

/**
 * Payslips (as Xero's): each confirmed pay, newest first, with a start and end date and Download selected payslips.
 * A row opens its payslip. Downloading opens the browser's print window with the chosen payslips, a page each,
 * where "Save as PDF" keeps them.
 */
export function PayslipsTab({ file, today, employer, payrollHref }: { file: EmployeeFile; today: string; employer: Employer; payrollHref: string }) {
  const { slips } = file.tabs;
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [oldest, setOldest] = useState(false);
  const [size, setSize] = useState<number>(5);
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<Payslip | null>(null);
  const [printing, setPrinting] = useState<Payslip[] | null>(null);

  useEffect(() => {
    if (!printing) return;
    const done = () => setPrinting(null);
    document.body.classList.add("et-printing");
    window.addEventListener("afterprint", done);
    window.print();
    return () => {
      document.body.classList.remove("et-printing");
      window.removeEventListener("afterprint", done);
    };
  }, [printing]);

  const found = slips.filter((s) => (!from || s.pay >= from) && (!to || s.pay <= to));
  const list = oldest ? [...found].reverse() : found;
  const pages = Math.max(1, Math.ceil(list.length / size));
  const at = Math.min(page, pages);
  const rows = list.slice((at - 1) * size, at * size);
  const chosen = list.filter((s) => picked.has(s.run));
  const tick = (id: string, on: boolean) => {
    const next = new Set(picked);
    if (on) next.add(id);
    else next.delete(id);
    setPicked(next);
  };
  const filtered = !!(from || to);

  return (
    <div className="edt-card">
      <div className="edt-card-h edt-head et-slips-head">
        <h3>Payslip history</h3>
        <div className="et-range">
          <Day label="Start date" value={from} onChange={(d) => (setFrom(d), setPage(1))} today={today} max={to || undefined} />
          <Day label="End date" value={to} onChange={(d) => (setTo(d), setPage(1))} today={today} min={from || undefined} />
          <button type="button" className="bbtn primary" disabled={!chosen.length} onClick={() => setPrinting(chosen)}>
            <Duo name="download" size={16} line />
            Download selected payslips
          </button>
        </div>
      </div>
      <div className="et-scroll">
        <table className="et-table et-click">
          <thead>
            <tr>
              <th scope="col" className="c-tick">
                <input type="checkbox" aria-label="Select all" disabled={!rows.length} checked={rows.length > 0 && rows.every((s) => picked.has(s.run))} onChange={(ev) => setPicked(ev.target.checked ? new Set([...picked, ...rows.map((s) => s.run)]) : new Set())} />
              </th>
              <th scope="col">Period</th>
              <th scope="col" aria-sort={oldest ? "ascending" : "descending"}>
                <button type="button" onClick={() => setOldest(!oldest)}>
                  Payment date <span aria-hidden="true">{oldest ? "↑" : "↓"}</span>
                </button>
              </th>
              <th scope="col" className="r">
                Total pay
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((s) => (
              <tr key={s.run} onClick={(ev) => !(ev.target as HTMLElement).closest("input, button") && setOpen(s)}>
                <td className="c-tick">
                  <input type="checkbox" aria-label={`Select the payslip for ${leaveDates(s.start, s.end)}`} checked={picked.has(s.run)} onChange={(ev) => tick(s.run, ev.target.checked)} />
                </td>
                <td>
                  <button type="button" className="et-open" onClick={() => setOpen(s)}>
                    {leaveDates(s.start, s.end)}
                  </button>
                </td>
                <td>{dayMonthYear(s.pay)}</td>
                <td className="r num">{money(s.net)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && (
          <Empty
            icon={<Duo name="note" size={26} line />}
            title={filtered ? "No payslips between those dates" : "No payslips"}
            text={filtered ? "Change the dates to see more." : <>They appear here when a pay run they are in is confirmed. <a href={payrollHref}>Open pay runs</a></>}
          />
        )}
      </div>
      <div className="et-pages">
        <span>
          Showing items {list.length ? `${(at - 1) * size + 1}–${(at - 1) * size + rows.length}` : "0"} of {list.length}
        </span>
        <label>
          <select className="inv-input inv-select" value={size} onChange={(ev) => (setSize(+ev.target.value), setPage(1))}>
            {SIZES.map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
          items per page
        </label>
        <label>
          Page
          <select className="inv-input inv-select" value={at} onChange={(ev) => setPage(+ev.target.value)}>
            {Array.from({ length: pages }, (_, i) => (
              <option key={i}>{i + 1}</option>
            ))}
          </select>
          of {pages}
        </label>
      </div>

      {open && (
        <Dialog
          title={`Payslip, ${leaveDates(open.start, open.end)}`}
          wide
          onClose={() => setOpen(null)}
          foot={
            <>
              <button type="button" className="bbtn" onClick={() => setOpen(null)}>
                Close
              </button>
              <button type="button" className="bbtn primary" onClick={() => setPrinting([open])}>
                <Duo name="download" size={16} line />
                Download
              </button>
            </>
          }
        >
          <Slip s={open} file={file} employer={employer} />
        </Dialog>
      )}
      {printing &&
        createPortal(
          <div className="et-print" aria-hidden="true">
            {printing.map((s) => (
              <Slip key={s.run} s={s} file={file} employer={employer} />
            ))}
          </div>,
          document.body,
        )}
    </div>
  );
}
