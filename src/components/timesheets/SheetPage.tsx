"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { dayMonthYear, hours as figure, r2, readHours, SHEET_RATES, sheetDates, showSheetHours, type SheetFile } from "@server/payroll";
import { timesheetAction } from "@/app/employee-actions";
import { Ask, Note, Problem, useOp } from "@/components/employees/tabs/kit";
import { ARROW_LEFT, Svg } from "@/components/employees/PersonalFields";
import { Duo } from "@/components/ui/duo-icons";
import { useToast } from "@/lib/use-toast";
import { SheetFace, Stage, Tick } from "./sheet-parts";
import type { SheetOp } from "./SheetsPage";

interface Line {
  key: string;
  hours: string[];
}
const r4 = (n: number) => Math.round(n * 10000) / 10000;
const sum = (list: readonly (number | null)[]) => r4(list.reduce<number>((a, b) => a + (b && !Number.isNaN(b) ? b : 0), 0));
const weekday = new Intl.DateTimeFormat("en-AU", { weekday: "short", timeZone: "UTC" });
const dayMonth = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", timeZone: "UTC" });
const at = (d: string) => new Date(`${d}T00:00:00Z`);
const rateName = (k: string) => SHEET_RATES.find((r) => r.k === k)?.l ?? k;
const typed = (lines: SheetFile["lines"], clock: boolean): Line[] => lines.map((l) => ({ key: l.key, hours: l.hours.map((h) => (h ? showSheetHours(h, clock) : "")) }));

/**
 * One timesheet (/o/[id]/timesheets/[sheetId]; the user's design image, 2026-12-11): hours a day on each earnings
 * rate, a week to a table, as hours and minutes or decimals. A draft, declined or pending one can be changed; an
 * approved one goes back to draft first; one paid in a confirmed pay run ("Processed") can't be.
 */
export function SheetPage({ companyId, file, canEdit, today, run, self, onDirty }: { companyId: string; file: SheetFile; canEdit: boolean; today: string; run?: SheetOp; /** The employee filling in their own (the staff portal): the address of their list. */ self?: string; /** Told when there are hours not yet saved, so leaving another way can ask first. */ onDirty?: (on: boolean) => void }) {
  const base = self ?? `/o/${companyId}/timesheets`;
  const router = useRouter();
  const { say, node: toast } = useToast();
  const op = useOp(run ?? ((name, data) => timesheetAction(companyId, name, data)), say);
  const [clock, setClock] = useState(false);
  const [asking, setAsking] = useState<"" | "delete" | "decline" | "leave">("");
  const opens = canEdit && file.stage !== "approved" && file.stage !== "processed" && !(self && file.stage === "pending");
  const [lines, setLines] = useState<Line[]>(() => typed(file.lines, clock));
  // a Save came back: start again from what is on file
  const onFile = JSON.stringify(file.lines);
  const [seen, setSeen] = useState(onFile);
  if (onFile !== seen) {
    setSeen(onFile);
    setLines(typed(file.lines, clock));
  }
  const numbers = lines.map((l) => ({ key: l.key, hours: file.days.map((_, i) => readHours(l.hours[i])) }));
  const plain = (list: readonly { key: string; hours: readonly (number | null)[] }[]) => JSON.stringify(list.map((l) => [l.key, l.hours.map((h) => h ?? 0)]));
  const dirty = opens && plain(numbers) !== plain(file.lines);
  useEffect(() => {
    onDirty?.(dirty);
    return () => onDirty?.(false);
  }, [dirty, onDirty]);
  const wrong = numbers.some((l) => l.hours.some((h) => Number.isNaN(h)));
  const dayTotal = (i: number) => sum(numbers.map((l) => l.hours[i]));
  const total = sum(file.days.map((_, i) => dayTotal(i)));
  const over = file.days.find((_, i) => dayTotal(i) > 24);
  const box = useRef<HTMLDivElement>(null);

  const type = (n: number, i: number, v: string) => setLines((all) => all.map((l, j) => (j === n ? { ...l, hours: file.days.map((_, k) => (k === i ? v : (l.hours[k] ?? ""))) } : l)));
  const shown = (n: number) => showSheetHours(n, clock);
  /** A figure typed either way is shown the chosen way. */
  const tidy = (n: number, i: number) => {
    const h = numbers[n]?.hours[i];
    if (h !== null && h !== undefined && !Number.isNaN(h)) type(n, i, h ? shown(h) : "");
  };
  const format = (c: boolean) => {
    setClock(c);
    setLines(
      lines.map((l, n) => ({
        ...l,
        hours: file.days.map((_, i) => {
          const h = numbers[n].hours[i];
          return h ? showSheetHours(h, c) : (l.hours[i] ?? "");
        }),
      })),
    );
  };
  const send = (name: string) => {
    if (wrong) return box.current?.querySelector<HTMLElement>("[aria-invalid='true']")?.focus();
    op.send(name, { id: file.id, lines });
  };
  const dayClass = (d: string) => (d === today ? "now" : at(d).getUTCDay() % 6 === 0 ? "end" : "");
  const used = new Set(lines.map((l) => l.key));
  const left = SHEET_RATES.filter((r) => !used.has(r.k));
  const weeks: (number | null)[][] = [];
  for (let i = 0; i < file.days.length; i += 7) weeks.push(Array.from({ length: 7 }, (_, k) => (i + k < file.days.length ? i + k : null)));
  const by = file.decidedBy ? ` ${dayMonthYear(file.decidedOn)} by ${file.decidedBy}` : "";
  const state =
    file.stage === "processed"
      ? "Paid in a confirmed pay run, so it can't be changed"
      : wrong
        ? "Enter hours like 7.5 or 7:30"
        : over
          ? `${weekday.format(at(over))} ${dayMonth.format(at(over))} has more than 24 hours`
          : dirty
            ? "Save to keep what you changed"
            : { approved: `Approved${by}. Its hours go into the pay run for these dates`, pending: "Waiting for approval", declined: `Declined${by}`, draft: self ? "Send it for approval when it is complete" : "Submit it for approval, or approve it now" }[file.stage];

  const unit = clock ? "" : "h";
  const gap = file.expected === null ? 0 : r2(total - file.expected);
  const sums: (readonly [string, string, string, string])[] = [
    ["Total hours", shown(total), unit, !total ? "No hours entered yet" : file.expected === null ? "This pay period" : !gap ? "Same as usual" : `${shown(Math.abs(gap))}${clock ? "" : " h"} ${gap < 0 ? "under" : "over"} usual`],
    ...(file.expected === null ? [] : [["Usual hours", shown(file.expected), unit, { weekly: "Each week", fortnightly: "Each fortnight", monthly: "Each month" }[file.freq]] as const]),
    ["Days worked", String(file.days.filter((_, i) => dayTotal(i) > 0).length), "", "This pay period"],
  ];
  const worded = (n: number) => `${shown(n)}${clock ? "" : n === 1 ? " hour" : " hours"}`;
  const zero = (n: number) => (n ? "num" : "num zero");
  const weekSum = (week: readonly (number | null)[]) => sum(week.map((i) => (i === null ? 0 : dayTotal(i))));
  const span = (week: readonly (number | null)[]) => {
    const days = week.filter((i) => i !== null);
    return `${dayMonth.format(at(file.days[days[0]]))} to ${dayMonth.format(at(file.days[days[days.length - 1]]))}`;
  };

  return (
    <div className="inv2 ts tsd" aria-busy={op.busy} ref={box}>
      <header className="inv2-head">
        <Link
          href={base}
          className="edt-back"
          aria-label="Back to Timesheets"
          onClick={(e) => {
            if (!dirty) return;
            e.preventDefault();
            setAsking("leave");
          }}
        >
          <Svg d={ARROW_LEFT} size={18} />
        </Link>
        <div className="edt-top-text">
          <nav className="edt-crumbs" aria-label="Breadcrumb">
            <Link href={base}>Timesheets</Link>
          </nav>
          <h2>Timesheet for {sheetDates(file.start, file.end)}</h2>
        </div>
        <div className="ts-pills">
          <Stage stage={file.stage} />
          <div className="seg" role="group" aria-label="Display format">
            {([[true, "Hours and minutes"], [false, "Decimal"]] as const).map(([c, label]) => (
              <button key={label} type="button" aria-pressed={clock === c} onClick={() => format(c)}>
                {label}
              </button>
            ))}
          </div>
        </div>
      </header>

      {!asking && <Problem error={op.error} />}
      <section className="edt-card ts-top" aria-label="Summary">
        <SheetFace id={file.emp} name={file.name} photo={file.photo} />
        <div className="ts-who">
          {self ? (
            <b className="ts-name">{file.name}</b>
          ) : (
            <Link className="ts-name" href={`/o/${companyId}/employees/${encodeURIComponent(file.emp)}`}>
              {file.name}
            </Link>
          )}
          <span>
            Made {dayMonthYear(file.on)} by {file.by}
          </span>
        </div>
        <dl className="ts-sum">
          {sums.map(([k, v, unit, line]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>
                <span className="num">{v}</span>
                {unit && ` ${unit}`}
              </dd>
              <dd className="l">{line}</dd>
            </div>
          ))}
        </dl>
      </section>

      {file.holidays.length > 0 && (
        <Note>
          {file.holidays.map((h) => `${h.name} is on ${dayMonth.format(at(h.date))}`).join(", ")}. Work on a public holiday is usually paid at the public holiday rate.
        </Note>
      )}

      <section className="edt-card ts-card" aria-label="Hours">
        {weeks.map((week, w) => (
          <div className="ts-week" key={w}>
            <div className="ts-week-h">
              <h3>{weeks.length > 1 ? `Week ${w + 1}` : "Hours"}</h3>
              <span>{span(week)}</span>
              <b>
                <span className="sr">Week total: </span>
                {worded(weekSum(week))}
              </b>
            </div>
            <div className="ts-scroll">
              <table className="ts-grid">
                <thead>
                  <tr>
                    <th scope="col" className="ts-rate">
                      Earnings rate
                    </th>
                    {week.map((i, k) => {
                      if (i === null) return <th key={k} aria-hidden="true" />;
                      const hol = file.holidays.find((h) => h.date === file.days[i]);
                      return (
                        <th key={k} scope="col" className={`${dayClass(file.days[i])}${hol ? " hol" : ""}`} title={hol?.name}>
                          <span>
                            <b>{weekday.format(at(file.days[i]))}</b>
                            {file.days[i] === today ? "Today" : dayMonth.format(at(file.days[i]))}
                          </span>
                        </th>
                      );
                    })}
                    <th scope="col" className="ts-tot">
                      Total
                    </th>
                    {opens && <th className="ts-x" aria-label="Remove" />}
                  </tr>
                </thead>
                <tbody>
                  {lines.map((l, n) => (
                    <tr key={n}>
                      <td className="ts-rate">
                        {opens && w === 0 ? (
                          <select className="inv-input inv-select" aria-label="Earnings rate" value={l.key} onChange={(e) => setLines(lines.map((x, j) => (j === n ? { ...x, key: e.target.value } : x)))}>
                            {SHEET_RATES.filter((r) => r.k === l.key || !used.has(r.k)).map((r) => (
                              <option key={r.k} value={r.k}>
                                {r.l}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="ts-rate-n">{rateName(l.key)}</span>
                        )}
                      </td>
                      {week.map((i, k) => {
                        if (i === null) return <td key={k} aria-hidden="true" />;
                        const day = at(file.days[i]);
                        const h = numbers[n].hours[i];
                        return (
                          <td key={k} className={dayClass(file.days[i])}>
                            {opens ? (
                              <input
                                className={`inv-input num${Number.isNaN(h) ? " invalid" : ""}`}
                                inputMode={clock ? "text" : "decimal"}
                                autoComplete="off"
                                placeholder={clock ? "0:00" : "0"}
                                aria-label={`${rateName(l.key)}, ${weekday.format(day)} ${dayMonth.format(day)}`}
                                aria-invalid={Number.isNaN(h) ? true : undefined}
                                value={l.hours[i] ?? ""}
                                onChange={(e) => type(n, i, e.target.value)}
                                onBlur={() => tidy(n, i)}
                              />
                            ) : (
                              <span className={`ts-fig num${h ? "" : " zero"}`}>{h ? shown(h) : "–"}</span>
                            )}
                          </td>
                        );
                      })}
                      <td className="ts-tot num">{shown(sum(week.map((i) => (i === null ? 0 : numbers[n].hours[i]))))}</td>
                      {opens && (
                        <td className="ts-x">
                          {w === 0 && lines.length > 1 && (
                            <button type="button" className="et-icon" aria-label={`Remove ${rateName(l.key)}`} onClick={() => setLines(lines.filter((_, j) => j !== n))}>
                              <Duo name="x" size={17} stroke={2} />
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td className="ts-rate">{weeks.length > 1 ? "Week total" : "Day total"}</td>
                    {week.map((i, k) => (
                      <td key={k} className={zero(i === null ? 0 : dayTotal(i))}>
                        {i === null ? "" : shown(dayTotal(i))}
                      </td>
                    ))}
                    <td className="ts-tot num">{shown(weekSum(week))}</td>
                    {opens && <td className="ts-x" />}
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        ))}
        <div className="ts-foot">
          {opens && left.length > 0 ? (
            <button type="button" className="et-add" onClick={() => setLines([...lines, { key: left[0].k, hours: [] }])}>
              <Duo name="plus" size={15} stroke={2.2} />
              Add earnings rate
            </button>
          ) : (
            <span />
          )}
          <p>
            Pay period total <b>{worded(total)}</b>
          </p>
        </div>
      </section>

      <div className="edt-card inv2-foot">
        {canEdit && file.stage !== "processed" && (!self || opens) && (
          <button type="button" className="bbtn danger" disabled={op.busy} onClick={() => setAsking("delete")}>
            Delete
          </button>
        )}
        <p className={wrong || over ? "imp-why" : undefined}>{state}</p>
        {!opens && (
          <Link className="bbtn" href={base}>
            Close
          </Link>
        )}
        {canEdit && file.stage === (self ? "pending" : "approved") && (
          <button type="button" className="bbtn" disabled={op.busy} onClick={() => op.send("draft", { id: file.id })}>
            Change back to draft
          </button>
        )}
        {opens && (
          <>
            {file.stage === "pending" && (
              <button type="button" className="bbtn" disabled={op.busy} onClick={() => setAsking("decline")}>
                Decline
              </button>
            )}
            <button type="button" className="bbtn" disabled={op.busy || !dirty} onClick={() => send("save")}>
              Save
            </button>
            {file.stage !== "pending" && (
              <button type="button" className={`bbtn${self ? " primary" : ""}`} disabled={op.busy} onClick={() => send("submit")}>
                Submit for approval
              </button>
            )}
            {!self && (
              <button type="button" className="bbtn primary" disabled={op.busy} onClick={() => send("approve")}>
                <Tick />
                {op.busy ? "Saving…" : "Approve"}
              </button>
            )}
          </>
        )}
      </div>

      {asking === "leave" && <Ask title="Leave without saving?" text="What you changed on this timesheet isn't saved yet." yes="Leave" onYes={() => router.push(base)} onClose={() => setAsking("")} />}
      {(asking === "delete" || asking === "decline") && (
        <Ask
          title={asking === "delete" ? "Delete this timesheet?" : "Decline this timesheet?"}
          text={`${file.name}: ${sheetDates(file.start, file.end)}, ${figure(total)} hours.${asking === "delete" && file.stage === "approved" ? " Its hours come out of the open pay run." : ""}`}
          yes={asking === "delete" ? "Delete" : "Decline"}
          busy={op.busy}
          error={op.error}
          onYes={() =>
            op.send(asking, { id: file.id }, () => {
              setAsking("");
              if (asking === "delete") router.push(base);
            })
          }
          onClose={() => (op.clear(), setAsking(""))}
        />
      )}
      {toast}
    </div>
  );
}
