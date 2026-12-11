"use client";

import { useState } from "react";
import { dayMonthYear, leaveDates, money, r2, type EmployeeFile, type Payslip } from "@server/payroll";
import { Svg } from "@/components/employees/PersonalFields";
import { Duo } from "@/components/ui/duo-icons";
import { Slip, type Employer } from "@/components/payslip/Slip";
import { usePrintSlips } from "@/components/payslip/usePrint";
import { CardHead, Day, Dialog, Empty, Figures } from "./kit";

const SIZES = [5, 10, 15, 30, 60] as const;
const EVERY = { weekly: "Every week", fortnightly: "Every fortnight", monthly: "Every month" } as const;

/**
 * Payslips (as Xero's): each confirmed pay, newest first, with a start and end date and Download selected payslips.
 * A row opens its payslip. Downloading opens the browser's print window with the chosen payslips, a page each,
 * where "Save as PDF" keeps them. Its look is the user's design image of 2026-12-11: three figures for this
 * financial year, then the dates and the list, each row with View and Download.
 */
export function PayslipsTab({ file, today, employer, payrollHref }: { file: { entry: { name: string; nextPay: string }; ytd: { from: string }; bank: unknown; tabs: { slips: EmployeeFile["tabs"]["slips"] } }; today: string; employer: Employer; /** Leave out on the employee's own page. */ payrollHref?: string }) {
  const { slips } = file.tabs;
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [oldest, setOldest] = useState(false);
  const [size, setSize] = useState<number>(5);
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<Payslip | null>(null);
  const { print: printSlips, node: printed } = usePrintSlips(employer);
  const setPrinting = (list: readonly Payslip[]) => printSlips(list.map((s) => ({ s, name: file.entry.name })));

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
  const { nextPay } = file.entry;
  // the figures: this financial year, whatever dates the list is narrowed to
  const year = slips.filter((s) => s.pay >= file.ytd.from && s.pay <= today);
  const [last, since] = [year[0], year[year.length - 1]];
  const when = !last ? "None yet" : year.length === 1 ? `Paid on ${dayMonthYear(last.pay)}` : `${year.every((s) => s.freq === last.freq) ? `${EVERY[last.freq]} since` : "Since"} ${dayMonthYear(since.pay)}`;

  return (
    <div className="edt-card">
      <CardHead title="Payslip history" icon="note" tone="amber" end="This financial year" />
      <div className="et-intro">
        <Figures
          plain
          items={[
            ["Payslips", String(year.length), when],
            ["Total pay", money(r2(year.reduce((t, s) => t + s.net, 0))), file.bank ? (payrollHref ? "Paid into their bank account" : "Paid into your bank account") : "After tax"],
            ["Last paid", last ? dayMonthYear(last.pay) : "Not yet", nextPay ? `Next pay day ${dayMonthYear(nextPay)}` : payrollHref ? "No next pay day set" : undefined],
          ]}
        />
        <div className="et-range">
          <Day label="Paid from" value={from} onChange={(d) => (setFrom(d), setPage(1))} today={today} max={to || undefined} />
          <Day label="Paid to" value={to} onChange={(d) => (setTo(d), setPage(1))} today={today} min={from || undefined} />
          <button type="button" className="bbtn primary" disabled={!chosen.length} onClick={() => setPrinting(chosen)}>
            <Duo name="download" size={16} line />
            Download selected payslips
          </button>
        </div>
      </div>
      <div className="et-scroll">
        <table className="et-table et-click et-slips">
          <thead>
            <tr>
              <th scope="col" className="c-tick">
                <input type="checkbox" aria-label="Select all" disabled={!rows.length} checked={rows.length > 0 && rows.every((s) => picked.has(s.run))} onChange={(ev) => setPicked(ev.target.checked ? new Set([...picked, ...rows.map((s) => s.run)]) : new Set())} />
              </th>
              <th scope="col">Period</th>
              <th scope="col" aria-sort={oldest ? "ascending" : "descending"}>
                <button type="button" onClick={() => setOldest(!oldest)}>
                  Payment date
                  <Svg d={oldest ? "M12 19V5M6 11l6-6 6 6" : "M12 5v14M6 13l6 6 6-6"} size={13} />
                </button>
              </th>
              <th scope="col" className="r">
                Total pay
              </th>
              <th scope="col" className="c-do">
                <span className="sr">View and download</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((s) => {
              const dates = leaveDates(s.start, s.end);
              return (
                <tr key={s.run} className={picked.has(s.run) ? "picked" : undefined} onClick={(ev) => !(ev.target as HTMLElement).closest("input, button") && setOpen(s)}>
                  <td className="c-tick">
                    <input type="checkbox" aria-label={`Select the payslip for ${dates}`} checked={picked.has(s.run)} onChange={(ev) => tick(s.run, ev.target.checked)} />
                  </td>
                  <td>
                    <button type="button" className="et-open" onClick={() => setOpen(s)}>
                      {dates}
                    </button>
                  </td>
                  <td>{dayMonthYear(s.pay)}</td>
                  <td className="r">
                    <b>{money(s.net)}</b>
                  </td>
                  <td className="c-do">
                    <div>
                      <button type="button" className="et-icon" aria-label={`View the payslip for ${dates}`} title="View" onClick={() => setOpen(s)}>
                        <Duo name="eye" size={17} />
                      </button>
                      <button type="button" className="et-icon" aria-label={`Download the payslip for ${dates}`} title="Download" onClick={() => setPrinting([s])}>
                        <Duo name="download" size={17} />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!rows.length && (
          <Empty
            icon={<Duo name="note" size={26} line />}
            title={filtered ? "No payslips between those dates" : "No payslips"}
            text={filtered ? "Change the dates to see more." : <>They appear here when {payrollHref ? <>a pay run they are in is confirmed. <a href={payrollHref}>Open pay runs</a></> : "you are paid."}</>}
          />
        )}
      </div>
      <div className="et-pages">
        <span>
          Showing {list.length ? `${(at - 1) * size + 1}–${(at - 1) * size + rows.length}` : "0"} of {list.length}
        </span>
        <label>
          Show
          <select className="inv-input inv-select" value={size} onChange={(ev) => (setSize(+ev.target.value), setPage(1))}>
            {SIZES.map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
          a page
        </label>
        <div className="et-turn">
          <button type="button" aria-label="Previous page" disabled={at <= 1} onClick={() => setPage(at - 1)}>
            <Svg d="M15 18l-6-6 6-6" size={15} />
          </button>
          <span role="status">
            Page {at} of {pages}
          </span>
          <button type="button" aria-label="Next page" disabled={at >= pages} onClick={() => setPage(at + 1)}>
            <Svg d="M9 18l6-6-6-6" size={15} />
          </button>
        </div>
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
          <Slip s={open} name={file.entry.name} employer={employer} />
        </Dialog>
      )}
      {printed}
    </div>
  );
}
