"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { REPORT_SPANS, reportCell, spanDates, spanOf, type ReportAsk, type ReportDates, type ReportSpan, type ReportTable } from "@server/payroll";
import { Day, Empty, Pick } from "@/components/employees/tabs/kit";
import { usePrint } from "@/components/payslip/usePrint";
import { Duo } from "@/components/ui/duo-icons";
import { saveCsv } from "@/lib/csv";

function Table({ t }: { t: ReportTable }) {
  const cls = (i: number) => (t.heads[i].as ? "r num" : undefined);
  return (
    <table className="et-table prx-report rp-table">
      <thead>
        <tr>
          {t.heads.map((h) => (
            <th key={h.name} scope="col" className={h.as ? "r" : undefined}>
              {h.name}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {t.rows.map((r, i) => (
          <tr key={i} className={r.look === "head" ? "bold" : r.look}>
            {r.look === "head" ? (
              <td colSpan={t.heads.length}>{r.cells[0]}</td>
            ) : (
              r.cells.map((c, j) => (
                <td key={j} className={cls(j)}>
                  {reportCell(c, t.heads[j].as)}
                </td>
              ))
            )}
          </tr>
        ))}
      </tbody>
      {t.total && (
        <tfoot>
          <tr>
            {t.total.map((c, i) => (
              <td key={i} className={cls(i)}>
                {reportCell(c, t.heads[i].as)}
              </td>
            ))}
          </tr>
        </tfoot>
      )}
    </table>
  );
}

/** One payroll report (/o/[id]/reports/[report]): its dates and employee, the table, Print and Download. */
export function ReportPage({ companyId, business, report, ask, when, table, people, years, today }: {
  companyId: string;
  business: string;
  report: { key: string; name: string; about: string; dates: ReportDates };
  ask: ReportAsk;
  /** Its dates in words. */
  when: string;
  table: ReportTable;
  people: readonly (readonly [id: string, name: string])[];
  /** The financial years to choose from: the last day of each, and its name. */
  years: readonly (readonly [end: string, name: string])[];
  today: string;
}) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [f, setF] = useState(ask);
  const { print, node } = usePrint();
  const put = (part: Partial<ReportAsk>) => setF({ ...f, ...part });
  const yearly = report.dates === "year";
  const ranged = !yearly && report.dates !== "none" && report.dates !== "asat";
  const span = spanOf(f.from, f.to, today);
  const who = people.find(([id]) => id === ask.emp)?.[1];
  const changed = f.from !== ask.from || f.to !== ask.to || f.emp !== ask.emp;
  const bad = report.dates !== "none" && (!f.to || (ranged && (!f.from || f.from > f.to)));
  const show = () => {
    const q = new URLSearchParams({ ...(ranged ? { from: f.from } : {}), ...(report.dates === "none" ? {} : { to: f.to }), ...(f.emp ? { emp: f.emp } : {}) });
    start(() => router.push(`/o/${companyId}/reports/${report.key}?${q}`));
  };

  return (
    <div className="emps lt">
      <section className="emp-panel" aria-labelledby="rp-title" aria-busy={busy}>
        <div className="emp-bar">
          <Link href={`/o/${companyId}/reports`} className="rp-back" aria-label="All payroll reports">
            <Duo name="next" size={16} stroke={2} />
          </Link>
          <h2 id="rp-title">{report.name}</h2>
          <span className="grow" />
          <button
            type="button"
            className="bbtn"
            disabled={!table.rows.length}
            onClick={() =>
              print([
                <article className="et-slip prx-print" key="r">
                  <h3>{report.name}</h3>
                  <p>{[business, who, when].filter(Boolean).join(", ")}</p>
                  <Table t={table} />
                  {table.note && <p>{table.note}</p>}
                </article>,
              ])
            }
          >
            Print
          </button>
          <button
            type="button"
            className="bbtn primary"
            disabled={!table.rows.length}
            onClick={() => saveCsv(`${report.key}${report.dates === "none" ? "" : `-${ask.to}`}`, [table.heads.map((h) => h.name), ...table.rows.map((r) => r.cells), ...(table.total ? [table.total] : [])])}
          >
            <Duo name="download" size={16} line />
            Download CSV
          </button>
        </div>
        <form
          className="prx-filter rp-ask"
          aria-label="What the report covers"
          onSubmit={(ev) => {
            ev.preventDefault();
            if (!bad) show();
          }}
        >
          <div>
            {ranged && <Pick label="Dates" value={span} onChange={(v) => v && put(spanDates(v as ReportSpan, today))} none="My own dates" options={REPORT_SPANS} />}
            {ranged && <Day label="From" value={f.from} onChange={(from) => put({ from })} today={today} error={f.from && f.to && f.from > f.to ? ["This is after the last day."] : undefined} />}
            {yearly && <Pick label="Financial year" value={f.to} onChange={(to) => put({ to, from: `${+to.slice(0, 4) - 1}-07-01` })} options={years} />}
            {report.dates !== "none" && !yearly && <Day label={ranged ? "To" : "As at"} value={f.to} onChange={(to) => put({ to })} today={today} />}
            <Pick label="Employee" value={f.emp} onChange={(emp) => put({ emp })} none="Everyone" options={people} />
            <button type="submit" className={`bbtn${changed ? " primary" : ""}`} disabled={!changed || bad || busy}>
              {busy ? "Updating…" : "Update"}
            </button>
          </div>
        </form>
        {table.rows.length ? (
          <>
            <p className="rp-when">
              <b>{when}</b>
              {who ? `, ${who}` : ""}
              {table.note && <small>{table.note}</small>}
            </p>
            <div className="et-scroll">
              <Table t={table} />
            </div>
            <span className="grow" />
          </>
        ) : (
          <div className="lt-body none">
            <Empty icon={<Duo name="note" size={26} line />} title="Nothing to report" text={report.dates === "none" ? "There is nobody on file yet." : `Nothing was found for ${report.dates === "asat" ? "that day" : yearly ? "that year" : "those dates"}${who ? ` for ${who}` : ""}.`} />
          </div>
        )}
        <p className="emp-foot">{report.about}</p>
      </section>
      {node}
    </div>
  );
}
