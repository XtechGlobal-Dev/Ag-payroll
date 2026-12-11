"use client";

import { hours, money, payInto, r2, type Journal, type PayInto, type Payslip } from "@server/payroll";
import { Dialog, Note } from "@/components/employees/tabs/kit";
import { usePrint } from "@/components/payslip/usePrint";
import { Duo } from "@/components/ui/duo-icons";
import { saveCsv } from "@/lib/csv";
import { JournalCard } from "./JournalCard";

export type ReportKind = "summary" | "activity" | "bank" | "journal";
export const REPORT_NAMES: Record<ReportKind, string> = { summary: "Payroll employee summary", activity: "Payroll activity details", journal: "Pay run journal", bank: "Bank payments" };

export interface ReportPay {
  id: string;
  name: string;
  slip: Payslip;
}
const part = (s: Payslip, ...kinds: string[]) => r2((s.adds ?? []).reduce((n, a) => n + (kinds.includes(a.kind) ? a.amt : 0), 0));
/** The employer's super on a pay. */
const superIn = (s: Payslip) => r2(s.sup + part(s, "super"));

type Cell = string | number;
interface Table {
  heads: readonly string[];
  /** Heads of money, from this column on. */
  figures: number;
  /** `bold`: a person's own heading. */
  rows: readonly { cells: readonly Cell[]; bold?: true }[];
  total: readonly Cell[];
}

function summary(pays: readonly ReportPay[]): Table {
  const rows = pays.map(({ name, slip: s }) => [name, s.gross, part(s, "pre", "post"), s.tax, superIn(s), part(s, "reimb"), s.net] as const);
  return { heads: ["Employee", "Earnings", "Deductions", "Tax", "Super", "Reimbursements", "Net pay"], figures: 1, rows: rows.map((cells) => ({ cells })), total: ["Total", ...[1, 2, 3, 4, 5, 6].map((i) => r2(rows.reduce((n, r) => n + (r[i] as number), 0)))] };
}

function activity(pays: readonly ReportPay[]): Table {
  const rows: Table["rows"][number][] = [];
  for (const { name, slip: s } of pays) {
    rows.push({ cells: [name, "", "", "", ""], bold: true });
    for (const l of s.lines) rows.push({ cells: ["Earnings", l.l, l.h ? hours(l.h) : "", l.h && l.rate ? money(l.rate) : "", l.amt] });
    for (const a of s.adds ?? []) if (a.kind !== "super") rows.push({ cells: [a.kind === "reimb" ? "Reimbursement" : "Deduction", a.l, "", "", a.kind === "reimb" ? a.amt : -a.amt] });
    rows.push({ cells: ["Tax", "PAYG tax", "", "", -s.tax] });
    if (s.sup) rows.push({ cells: ["Super", s.fund || "No fund yet", "", "", s.sup] });
    for (const a of s.adds ?? []) if (a.kind === "super") rows.push({ cells: ["Super", a.l, "", "", a.amt] });
    rows.push({ cells: ["Net pay", "", "", "", s.net] });
  }
  return { heads: ["Employee", "Detail", "Hours", "Rate", "Amount"], figures: 2, rows, total: ["Net pay for everyone", "", "", "", r2(pays.reduce((n, p) => n + p.slip.net, 0))] };
}

function bank(pays: readonly ReportPay[], into: Readonly<Record<string, readonly PayInto[]>>): Table {
  const rows = pays.flatMap((p) => {
    const parts = payInto(into[p.id] ?? [], p.slip.net);
    return parts.length ? parts.map((x) => [p.name, x.name, x.bsb, x.account, x.amount]) : p.slip.net > 0 ? [[p.name, "No bank account on file", "", "", p.slip.net]] : [];
  });
  return { heads: ["Employee", "Account name", "BSB", "Account number", "Amount"], figures: 4, rows: rows.map((cells) => ({ cells })), total: ["Total", "", "", "", r2(rows.reduce((n, r) => n + (r[4] as number), 0))] };
}

const show = (v: Cell) => (typeof v === "number" ? money(v) : v);

function Rows({ t }: { t: Table }) {
  const cls = (i: number) => (i >= t.figures ? "r num" : undefined);
  return (
    <table className="et-table prx-report">
      <thead>
        <tr>
          {t.heads.map((h, i) => (
            <th key={h} scope="col" className={i >= t.figures ? "r" : undefined}>
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {t.rows.map((r, i) => (
          <tr key={i} className={r.bold ? "bold" : undefined}>
            {r.bold ? <td colSpan={t.heads.length}>{r.cells[0]}</td> : r.cells.map((c, j) => <td key={j} className={cls(j)}>{show(c)}</td>)}
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr>
          {t.total.map((c, i) => (
            <td key={i} className={cls(i)}>
              {show(c)}
            </td>
          ))}
        </tr>
      </tfoot>
    </table>
  );
}

/** One of a pay run's reports (Xero's "View reports"), to look at, print or download. */
export function RunReport({ kind, companyId, runId, period, pays, into = {}, journal, canEdit, say, onClose }: {
  kind: ReportKind;
  companyId: string;
  runId: string;
  /** "Fortnight ending 28 Nov 2026". */
  period: string;
  pays: readonly ReportPay[];
  into?: Readonly<Record<string, readonly PayInto[]>>;
  journal?: Journal;
  canEdit: boolean;
  say: (msg: string) => void;
  onClose: () => void;
}) {
  const { print, node } = usePrint();
  const name = REPORT_NAMES[kind];
  const t = kind === "journal" ? null : kind === "bank" ? bank(pays, into) : kind === "activity" ? activity(pays) : summary(pays);
  return (
    <Dialog
      wide
      title={`${name}, ${period.charAt(0).toLowerCase()}${period.slice(1)}`}
      onClose={onClose}
      foot={
        <>
          <button type="button" className="bbtn" onClick={onClose}>
            Close
          </button>
          {t && (
            <>
              <button
                type="button"
                className="bbtn"
                onClick={() =>
                  print([
                    <article className="et-slip prx-print" key="r">
                      <h3>{name}</h3>
                      <p>{period}</p>
                      <Rows t={t} />
                    </article>,
                  ])
                }
              >
                Print
              </button>
              <button type="button" className="bbtn primary" onClick={() => saveCsv(`${name.toLowerCase().replace(/ /g, "-")}-${pays[0]?.slip.end ?? ""}`, [t.heads, ...t.rows.map((r) => r.cells), t.total])}>
                <Duo name="download" size={16} line />
                Download CSV
              </button>
            </>
          )}
        </>
      }
    >
      <div className="prx-report-body">
        {kind === "bank" && <Note>Account numbers are masked here. The bank file, under Make payment, has them whole.</Note>}
        {t ? (
          <div className="et-scroll">
            <Rows t={t} />
          </div>
        ) : (
          journal && <JournalCard companyId={companyId} runId={runId} journal={journal} canEdit={canEdit} say={say} />
        )}
      </div>
      {node}
    </Dialog>
  );
}
