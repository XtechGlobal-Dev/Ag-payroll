"use client";

import { startTransition, useActionState, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  awardInitials,
  awardLetters,
  awardUrl,
  changedPayRate,
  EARNINGS_CATEGORY,
  earningsNameOf as earningsName,
  FIND_MY_AWARD_URL,
  findAwards,
  initials,
  money,
  payGuideUrl,
  payRateChange,
  payRatesCsv,
  readPayRate,
  suggestAward,
  WAGE_REVIEW,
  type PayBasis,
} from "@server/payroll";
import { updatePayRatesAction } from "@/app/employee-actions";
import { Svg } from "@/components/employees/PersonalFields";
import { Duo } from "@/components/ui/duo-icons";
import { EMPTY_FORM } from "@/lib/form-state";

/** One employee whose pay rate is being updated: what the page needs of them, and no more. */
export interface RateRow {
  id: string;
  /** Their full name, middle name included ("Amelia Rose Clarke"). */
  name: string;
  /** First and last name ("Amelia Clarke"), and the first alone, for the page's sentences. */
  short: string;
  first: string;
  /** Their classification ("Retail Employee Level 1"). */
  cls: string;
  basis: PayBasis;
  /** Their annual salary or hourly rate now; 0 when none is on file yet. */
  rate: number;
  /** In the open pay run, so a new rate un-confirms them there. */
  inRun: boolean;
  photo: string;
}

const STEPS = ["Awards", "Earnings", "Review"] as const;

const perOf = (basis: PayBasis): string => (basis === "salary" ? "a year" : "an hour");
/** A rate as the tables show it: "$30.00", or a salary in whole dollars, "$63,232". */
const rateOf = (basis: PayBasis, rate: number): string => money(rate, basis === "salary" ? 0 : 2);
/** "1 pay line", "3 employees". */
const count = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

/** A pay line as it was confirmed, kept for the "Rates updated" screen: the page's own rows change once it is saved. */
interface DoneLine extends Pick<RateRow, "id" | "name" | "short" | "photo" | "cls" | "basis" | "inRun"> {
  from: number;
  to: number;
}

/** One of the six soft colours for a tile, the same each time for the same person or award. */
const toneOf = (key: string): number => [...key].reduce((n, c) => n + c.charCodeAt(0), 0) % 6;

const Ext = () => <Duo name="ext" size={13} stroke={2.2} />;
const LAYERS = "M12 3.2 3.2 7.8 12 12.4l8.8-4.6L12 3.2zM3.6 12.2 12 16.6l8.4-4.4M3.6 16.4 12 20.8l8.4-4.4";
const SPARK = "M12 3v4.2M12 16.8V21M3 12h4.2M16.8 12H21M5.6 5.6l3 3M15.4 15.4l3 3M18.4 5.6l-3 3M8.6 15.4l-3 3";
const CLOSE = "M6 6l12 12M18 6 6 18";
const SORT = "M8 5v14M8 5 5 8M8 5l3 3M16 19V5M16 19l-3-3M16 19l3-3";

/** "Download summary": the confirmed pay lines as a CSV file, made here in the browser. */
function downloadSummary(lines: readonly DoneLine[]) {
  const now = new Date();
  const day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  // the mark at the start tells Excel the file is UTF-8, so a name like "Zoë" opens right
  const url = URL.createObjectURL(new Blob(["﻿", payRatesCsv(lines)], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `pay-rate-changes-${day}.csv`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** The three steps, in a pill at the head's end: done ones ticked green, the open one solid blue. */
function Steps({ at }: { at: number }) {
  return (
    <ol className="prt-steps" aria-label="Update pay rates steps">
      {STEPS.map((label, i) => (
        <li key={label} className={i < at ? "done" : i === at ? "on" : undefined} aria-current={i === at ? "step" : undefined}>
          <span className="prt-dot">{i < at ? <Duo name="check" size={13} stroke={3} /> : i + 1}</span>
          <b>{label}</b>
          {i < at && <span className="sr"> (done)</span>}
        </li>
      ))}
    </ol>
  );
}

/** Their photo, or their initials on a soft coloured tile (`round` for the small one in a chip). */
function Face({ row, className = "" }: { row: Pick<RateRow, "id" | "short" | "photo">; className?: string }) {
  return row.photo ? (
    // eslint-disable-next-line @next/next/no-img-element -- a small data URL kept on the employee
    <img className={`prt-av ${className}`} src={row.photo} alt="" />
  ) : (
    <span className={`prt-av t${toneOf(row.id)} ${className}`} aria-hidden="true">
      {initials(row.short)}
    </span>
  );
}

/** How far a new rate is from the current one, as a pill: "+4.77%" green, "−5.00%" amber, "0.00%" grey. */
function Change({ from, to }: { from: number; to: number }) {
  return <i className={to < from ? "down" : to === from ? "same" : undefined}>{payRateChange(from, to)}</i>;
}

/**
 * "Update pay rates" for the employees ticked on the Employees page (/o/[id]/employees/pay-rates?ids=…), in
 * three steps, as in Xero, then a closing screen. All of it is built from the user's design images of 2026-12-10.
 *
 * 1. **Awards**: "Find your award". The modern awards, by search or first letter, each with a link to the award
 *    and to its pay guide on Fair Work, to look the new rates up; beside them, the award the business's name
 *    points to, the last wage review, and Fair Work's award finder. Nothing is chosen here: it is a reference.
 * 2. **Earnings**: "Select earnings". Each employee's pay line (their ordinary hours rate or their salary) with a
 *    box for the new rate; "Rate change" moves the ticked lines by an amount or a percentage. An employee with no
 *    pay rate on file has no line to update: the red card names them and links to their file.
 * 3. **Review**: "Confirm rate changes". Every line with a rate typed, with its current rate, the new one and the
 *    change; a line whose new rate is the one it has is named in an amber bar ("No change for …"), and can still
 *    be confirmed. "Confirm and apply changes" saves them all in one go.
 *
 * Then **"Rates updated"**: one card in the middle with the lines as they were confirmed, "Download summary" (a
 * CSV file made here) and "Back to employees". The page stays open for it; nothing is said on the list.
 *
 * `save` is the server action; it is a prop so a preview page can pass a stand-in.
 */
export function PayRatesPage({
  companyId,
  business,
  employees,
  listHref,
  save = updatePayRatesAction,
}: {
  companyId: string;
  /** The business's name, for "Suggested for your business". */
  business: string;
  employees: RateRow[];
  listHref: string;
  save?: typeof updatePayRatesAction;
}) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  // step 1
  const [query, setQuery] = useState("");
  const [letter, setLetter] = useState("");
  // step 2
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [ticked, setTicked] = useState<ReadonlySet<string>>(() => new Set());
  const [mode, setMode] = useState<"amount" | "percent">("amount");
  const [by, setBy] = useState("");
  const [filter, setFilter] = useState("all");
  const [zToA, setZToA] = useState(false);
  const [alertOff, setAlertOff] = useState(false);
  /** Said in the foot bar when Next or Apply was refused. */
  const [refused, setRefused] = useState("");
  const [state, action, pending] = useActionState(save, EMPTY_FORM);
  /** The lines as they were confirmed, once saved: the "Rates updated" screen. */
  const [done, setDone] = useState<DoneLine[] | null>(null);
  /** What was sent to be saved, until the server answers. */
  const sent = useRef<DoneLine[]>([]);
  /** "Change rate" on the Review step: the box to land in when the Earnings step opens. */
  const focusBox = useRef("");
  const heading = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);

  const letters = useMemo(() => awardLetters(), []);
  const awards = useMemo(() => {
    const found = findAwards(query);
    return letter ? found.filter((a) => a.name.toUpperCase().startsWith(letter)) : found;
  }, [query, letter]);
  const suggestion = useMemo(() => suggestAward(business), [business]);

  const one = employees.length === 1 ? employees[0] : null;
  const fileOf = (id: string) => `${listHref}/${encodeURIComponent(id)}?tab=employment`;

  /** No pay rate on file: nothing to update here. Their rate is first set on their own file. */
  const blocked = employees.filter((e) => !(e.rate > 0));
  /** Everyone else, with their new rate as read from their box: null while blank or wrong. */
  const lines = employees
    .filter((e) => e.rate > 0)
    .map((e) => {
      const read = readPayRate(e.basis, typed[e.id]);
      const next = read.error ? null : read.rate;
      return { ...e, next, wrong: read.error ?? "", changes: next !== null && next !== e.rate };
    });
  const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name) * (zToA ? -1 : 1);
  /** Every line with a rate typed goes to Review, a rate that is the same as the current one included. */
  const reviewing = lines.filter((r) => r.next !== null).sort(byName);
  const changing = reviewing.filter((r) => r.changes);
  const kept = reviewing.filter((r) => !r.changes);
  const kinds = [...new Set(lines.map((r) => earningsName(r.basis)))];
  const shown = lines.filter((r) => filter === "all" || earningsName(r.basis) === filter).sort(byName);
  const shownTicked = shown.filter((r) => ticked.has(r.id));
  const lineCount = `${count(reviewing.length, "pay line")} for ${count(reviewing.length, "employee")}`;

  // a new step starts at its heading, for the keyboard and for screen readers ("Change rate" lands in its box)
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const box = focusBox.current ? document.getElementById(`prt-rate-${focusBox.current}`) : null;
    focusBox.current = "";
    if (box instanceof HTMLInputElement) {
      box.focus();
      box.select();
      return;
    }
    heading.current?.focus();
    window.scrollTo({ top: 0 });
  }, [step]);

  // someone with no pay rate is sent to their file in another tab: back here, read the employees again
  useEffect(() => {
    if (!blocked.length) return;
    const onBack = () => document.visibilityState === "visible" && router.refresh();
    document.addEventListener("visibilitychange", onBack);
    return () => document.removeEventListener("visibilitychange", onBack);
  }, [blocked.length, router]);

  // the server's answer: saved (the closing screen, from what was sent), or refused (a rate, or the whole form)
  useEffect(() => {
    if (state.notice) {
      setDone(sent.current);
      setStep(3);
    } else if (state.fieldErrors) {
      setErrors(Object.fromEntries(Object.entries(state.fieldErrors).map(([name, list]) => [name.slice(5), list[0]])));
      setStep(1);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a new answer from the server matters
  }, [state]);

  const type = (id: string, value: string) => {
    setTyped((t) => ({ ...t, [id]: value }));
    if (errors[id]) setErrors(({ [id]: _gone, ...rest }) => rest);
    setRefused("");
  };

  const tick = (ids: string[], on: boolean) => {
    setTicked((was) => {
      const next = new Set(was);
      for (const id of ids) (on ? next.add(id) : next.delete(id));
      return next;
    });
    setRefused("");
  };

  /** "Apply": the ticked lines' rates moved by the amount or percentage typed, into their New rate boxes. */
  const apply = () => {
    // read against a rate too large to run out, so only what was typed can be wrong here
    if (changedPayRate("salary", 1e9, mode, by) === null) {
      setRefused(mode === "amount" ? "Enter the amount to change the rates by, like 1.50." : "Enter the percentage to change the rates by, like 4.75.");
      document.getElementById("prt-by")?.focus();
      return;
    }
    if (!shownTicked.length) {
      setRefused(shown.length ? "Tick the pay lines to change first." : "There are no pay lines to change.");
      return;
    }
    const next = { ...typed };
    const left: string[] = [];
    for (const r of shownTicked) {
      const rate = changedPayRate(r.basis, r.rate, mode, by);
      if (rate === null) left.push(r.short);
      else next[r.id] = r.basis === "salary" ? String(rate) : rate.toFixed(2);
    }
    setTyped(next);
    setErrors((was) => Object.fromEntries(Object.entries(was).filter(([id]) => !shownTicked.some((r) => r.id === id))));
    setRefused(left.length ? `That change would leave ${left.length === 1 ? left[0] : `${left.length} employees`} with no pay rate, so ${left.length === 1 ? "their rate was" : "their rates were"} left alone.` : "");
  };

  /** Earnings → Review: every box has to read as a rate, and at least one has to hold one. */
  const toReview = () => {
    const wrong = Object.fromEntries(lines.filter((r) => r.wrong).map((r) => [r.id, r.wrong]));
    setErrors(wrong);
    const n = Object.keys(wrong).length;
    if (n) {
      setFilter("all");
      setRefused(`Fix the ${n === 1 ? "rate" : `${n} rates`} marked in red.`);
      requestAnimationFrame(() => document.getElementById(`prt-rate-${Object.keys(wrong)[0]}`)?.focus());
      return;
    }
    if (!reviewing.length) {
      setRefused(lines.length === 1 ? "Type a new rate first, or apply a rate change." : "Type a new rate for at least one employee, or apply a rate change.");
      return;
    }
    setRefused("");
    setStep(2);
  };

  /** "Confirm and apply changes": every line on the Review step is sent, and kept for the closing screen. */
  const send = () => {
    const body = new FormData();
    body.set("companyId", companyId);
    for (const r of reviewing) body.set(`rate_${r.id}`, typed[r.id]);
    sent.current = reviewing.map((r) => ({ id: r.id, name: r.name, short: r.short, photo: r.photo, cls: r.cls, basis: r.basis, inRun: r.inRun, from: r.rate, to: r.next ?? r.rate }));
    startTransition(() => action(body));
  };

  const go = (to: number) => {
    setRefused("");
    setStep(to);
  };

  /** "Change rate" in the Review step's amber bar: back to Earnings, in that employee's New rate box. */
  const changeRate = (id: string) => {
    focusBox.current = id;
    setFilter("all");
    go(1);
  };

  const footLine =
    refused ||
    (step === 1
      ? !lines.length
        ? "Nothing to review, as no pay lines can be updated"
        : reviewing.length
          ? `${count(reviewing.length, "pay line")} to review`
          : "Type a new rate, or tick pay lines and apply a rate change"
      : lineCount);

  const doneChanged = done?.filter((l) => l.to !== l.from) ?? [];
  const doneKept = (done?.length ?? 0) - doneChanged.length;

  const showing = query.trim() ? `Matching “${query.trim()}”` : letter ? `Starting with ${letter}` : "Showing all";

  return (
    <div className="prt" aria-busy={pending}>
      <header className="inv2-head prt-head">
        <Link href={listHref} className="edt-back" aria-label="Close and go back to employees">
          <Svg d={CLOSE} size={18} />
        </Link>
        <div className="edt-top-text">
          <nav className="edt-crumbs" aria-label="Breadcrumb">
            <Link href={listHref}>Employees</Link>
            <span aria-hidden="true">›</span>
            <span aria-current="page">Update pay rates</span>
          </nav>
          <h2>Update pay rates</h2>
        </div>
        <Steps at={step} />
      </header>

      {step === 0 && (
        <div className="prt-cols">
          <section className="edt-card prt-find">
            <div className="prt-find-h">
              <span className="inv2-tile" aria-hidden="true">
                <Svg d={LAYERS} size={20} stroke={1.8} />
              </span>
              <div>
                <h3 ref={heading} tabIndex={-1}>
                  Find your award
                </h3>
                <p>Modern Awards set the minimum pay and conditions for most Australian employees. Find the latest pay rates for your award in their pay guide.</p>
              </div>
            </div>
            <div className="dir-search edt-find prt-search">
              <Duo name="search" size={18} />
              <input
                type="search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setLetter("");
                }}
                placeholder="Search by award name or number"
                aria-label="Search by award name or number"
                autoComplete="off"
                spellCheck={false}
              />
            </div>
            <div className="prt-letters" role="group" aria-label="Awards by first letter">
              <button
                type="button"
                className="all"
                aria-pressed={!letter && !query.trim()}
                onClick={() => {
                  setLetter("");
                  setQuery("");
                }}
              >
                All
              </button>
              {letters.map((l) => (
                <button
                  key={l}
                  type="button"
                  aria-pressed={letter === l}
                  aria-label={`Awards starting with ${l}`}
                  onClick={() => {
                    setLetter(letter === l ? "" : l);
                    setQuery("");
                  }}
                >
                  {l}
                </button>
              ))}
            </div>
            <div className="prt-count">
              <p role="status">
                Awards <span>({awards.length})</span>
              </p>
              <span>{showing}</span>
            </div>
            {awards.length ? (
              <ul className="prt-list" aria-label="Modern awards">
                {awards.map((a) => (
                  <li key={a.code} className="prt-award">
                    <span className={`prt-av t${Number(a.code.slice(2)) % 6}`} aria-hidden="true">
                      {awardInitials(a.name)}
                    </span>
                    <span className="prt-award-text">
                      <a href={awardUrl(a.code)} target="_blank" rel="noreferrer">
                        {a.name}
                        <Ext />
                        <span className="sr"> (opens the award on the Fair Work website in a new tab)</span>
                      </a>
                      <small className="num">{a.code}</small>
                    </span>
                    <a className="prt-guide" href={payGuideUrl(a.code)} target="_blank" rel="noreferrer" aria-label={`Pay guide for the ${a.name} (opens in a new tab)`}>
                      Pay guide
                      <Ext />
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="prt-none">
                <b>No awards match “{query.trim()}”</b>
                <p>
                  Check the spelling, or search by the award&apos;s number, like MA000004. You can also{" "}
                  <a className="inv-link" href={FIND_MY_AWARD_URL} target="_blank" rel="noreferrer">
                    find your award on Fair Work
                    <Ext />
                    <span className="sr"> (opens the Fair Work website in a new tab)</span>
                  </a>
                  .
                </p>
                <button type="button" className="bbtn" onClick={() => setQuery("")}>
                  Clear search
                </button>
              </div>
            )}
          </section>

          <aside className="prt-side" aria-label="Help with awards">
            {suggestion && (
              <section className="edt-card prt-sug">
                <h3>
                  <Svg d={SPARK} size={16} stroke={2} />
                  Suggested for your business
                </h3>
                <div className="prt-sug-box">
                  <span className="prt-sug-av" aria-hidden="true">
                    {awardInitials(suggestion.name)}
                  </span>
                  <span>
                    <b>{suggestion.name}</b>
                    <small className="num">{suggestion.code}</small>
                  </span>
                </div>
                <p>
                  Based on your business name, {business}. Check it covers {one ? `${one.first}’s` : "your employees’"} work before you use it.
                </p>
                <a className="bbtn primary" href={payGuideUrl(suggestion.code)} target="_blank" rel="noreferrer">
                  Open pay guide
                  <Ext />
                  <span className="sr"> (opens in a new tab)</span>
                </a>
              </section>
            )}
            <section className="edt-card prt-info">
              <h3>
                <span className="prt-tile green" aria-hidden="true">
                  <Duo name="trend" size={16} stroke={2} />
                </span>
                Minimum wages went up
              </h3>
              <p>
                From {WAGE_REVIEW.fromText}, award minimum wages increased by {WAGE_REVIEW.awardsUp}%. The National Minimum Wage is now ${WAGE_REVIEW.minimumHourly} per hour.
              </p>
              <small>
                Source:{" "}
                <a href={WAGE_REVIEW.source} target="_blank" rel="noreferrer">
                  Fair Work Ombudsman<span className="sr"> (opens in a new tab)</span>
                </a>
              </small>
            </section>
            <section className="edt-card prt-info">
              <h3>
                <span className="prt-tile" aria-hidden="true">
                  <Duo name="info" size={16} stroke={2} />
                </span>
                Not sure which awards apply?
              </h3>
              <p>Fair Work lists every award with who it covers.</p>
              <a className="prt-out" href={FIND_MY_AWARD_URL} target="_blank" rel="noreferrer">
                Find your award on Fair Work
                <Ext />
                <span className="sr"> (opens the Fair Work website in a new tab)</span>
              </a>
            </section>
          </aside>
        </div>
      )}

      {step === 1 && blocked.length > 0 && !alertOff && (
        <section className="prt-alert" aria-label="Employees who can't be updated in bulk">
          <span className="prt-alert-ic" aria-hidden="true">
            <Duo name="alert" size={18} stroke={2} />
          </span>
          <div>
            <b>
              {blocked.length === 1 ? "1 employee" : `${blocked.length} employees`} can&apos;t be updated in bulk
            </b>
            <p>These employees don&apos;t have a pay rate on file yet, so they have no ordinary hours earnings that can be updated in bulk:</p>
            <div className="prt-chips">
              {blocked.map((e) =>
                blocked.length === 1 ? (
                  <span key={e.id} className="prt-chip">
                    <Face row={e} className="round" />
                    {e.short}
                  </span>
                ) : (
                  <a key={e.id} className="prt-chip" href={fileOf(e.id)} target="_blank" rel="noreferrer">
                    <Face row={e} className="round" />
                    {e.short}
                    <Ext />
                    <span className="sr"> (opens their file in a new tab)</span>
                  </a>
                ),
              )}
              {blocked.length === 1 && (
                <a className="prt-out" href={fileOf(blocked[0].id)} target="_blank" rel="noreferrer">
                  Open their file
                  <Ext />
                  <span className="sr"> (opens in a new tab)</span>
                </a>
              )}
            </div>
          </div>
          <button type="button" className="prt-alert-x" aria-label="Dismiss" onClick={() => setAlertOff(true)}>
            <Svg d={CLOSE} size={16} stroke={2} />
          </button>
        </section>
      )}

      {step === 1 && (
        <section className="edt-card prt-card">
          <div className="prt-intro">
            <h3 ref={heading} tabIndex={-1}>
              Select earnings
            </h3>
            <p>Update hourly and rate-based pay lines in bulk or edit individually. Fixed amounts are not included.</p>
          </div>
          <div className="prt-tools">
            <b id="prt-change">Rate change</b>
            <span className="prt-seg" role="group" aria-labelledby="prt-change">
              <button type="button" aria-pressed={mode === "amount"} onClick={() => setMode("amount")}>
                Amount
              </button>
              <button type="button" aria-pressed={mode === "percent"} onClick={() => setMode("percent")}>
                Percentage
              </button>
            </span>
            <span className={`prt-by ${mode}`}>
              <i aria-hidden="true">{mode === "amount" ? "$" : "%"}</i>
              <input
                id="prt-by"
                className="num"
                inputMode="decimal"
                autoComplete="off"
                placeholder="0.00"
                value={by}
                onChange={(e) => {
                  setBy(e.target.value);
                  setRefused("");
                }}
                onKeyDown={(e) => e.key === "Enter" && apply()}
                aria-label={mode === "amount" ? "Amount to change the ticked rates by, in dollars" : "Percentage to change the ticked rates by"}
              />
            </span>
            <button type="button" className="bbtn" onClick={apply}>
              Apply
            </button>
            <select className="prt-filter" value={kinds.includes(filter) ? filter : "all"} onChange={(e) => setFilter(e.target.value)} aria-label="Earnings shown">
              <option value="all">All earnings</option>
              {kinds.map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>
          </div>
          <div className="prt-table" role="table" aria-label="Pay lines">
            <div className="prt-row head" role="row">
              <span role="columnheader">
                <input
                  type="checkbox"
                  className="prt-tick"
                  aria-label="Select every pay line listed"
                  disabled={!shown.length}
                  checked={shown.length > 0 && shownTicked.length === shown.length}
                  onChange={(e) =>
                    tick(
                      shown.map((r) => r.id),
                      e.target.checked,
                    )
                  }
                />
              </span>
              <span role="columnheader" aria-sort={zToA ? "descending" : "ascending"}>
                <button type="button" className="prt-sort" onClick={() => setZToA(!zToA)} title={zToA ? "Sorted Z to A" : "Sorted A to Z"}>
                  Employee
                  <Svg d={SORT} size={13} stroke={2} />
                </button>
              </span>
              <span role="columnheader">Classification</span>
              <span role="columnheader">Earnings name</span>
              <span role="columnheader">Earnings category</span>
              <span role="columnheader" className="r">
                Current rate
              </span>
              <span role="columnheader" className="r">
                New rate
              </span>
              <span role="columnheader" className="r">
                Change
              </span>
            </div>
            {shown.map((r) => {
              const error = errors[r.id];
              return (
                <div key={r.id} className={`prt-row${ticked.has(r.id) ? " picked" : ""}`} role="row">
                  <span role="cell">
                    <input type="checkbox" className="prt-tick" aria-label={`Select ${r.short}'s ${earningsName(r.basis).toLowerCase()}`} checked={ticked.has(r.id)} onChange={(e) => tick([r.id], e.target.checked)} />
                  </span>
                  <span className="prt-who" role="cell">
                    <Face row={r} className="round" />
                    <b>{r.short}</b>
                  </span>
                  <span role="cell" data-label="Classification">
                    {r.cls || <em className="prt-unset">Not set</em>}
                  </span>
                  <span role="cell" data-label="Earnings name">
                    {earningsName(r.basis)}
                  </span>
                  <span role="cell" data-label="Earnings category">
                    <span className="prt-cat">{EARNINGS_CATEGORY}</span>
                  </span>
                  <span className="prt-now num r" role="cell" data-label="Current rate">
                    {rateOf(r.basis, r.rate)}
                    <small>{perOf(r.basis)}</small>
                  </span>
                  <span className="prt-new r" role="cell" data-label="New rate">
                    <span className="prt-in">
                      <i aria-hidden="true">$</i>
                      <input
                        id={`prt-rate-${r.id}`}
                        className={`num${error ? " invalid" : ""}`}
                        inputMode="decimal"
                        autoComplete="off"
                        placeholder={r.basis === "salary" ? String(r.rate) : r.rate.toFixed(2)}
                        value={typed[r.id] ?? ""}
                        onChange={(e) => type(r.id, e.target.value)}
                        onKeyDown={(e) => e.key === "Enter" && toReview()}
                        aria-label={`New ${r.basis === "salary" ? "annual salary" : "hourly rate"} for ${r.short}`}
                        aria-invalid={error ? true : undefined}
                        aria-describedby={error ? `prt-err-${r.id}` : undefined}
                      />
                    </span>
                  </span>
                  <span className="prt-chg num r" role="cell" data-label="Change">
                    {r.next !== null ? <Change from={r.rate} to={r.next} /> : "–"}
                  </span>
                  {error && (
                    <span className="field-error prt-err" id={`prt-err-${r.id}`}>
                      {error}
                    </span>
                  )}
                </div>
              );
            })}
            {!lines.length && (
              <div className="prt-void big">
                <span className="prt-void-ic" aria-hidden="true">
                  <Svg d={LAYERS} size={27} stroke={1.7} />
                </span>
                <b>No hourly or rate-based pay lines to update</b>
                <p>
                  {blocked.length === 1 ? `${blocked[0].short} has` : `These ${blocked.length} employees have`} no pay rate on file yet. Add it on their file, then come back to update the rate.
                </p>
                {/* one person is named in the line above and has the button; several are listed, each a link to their file */}
                {blocked.length > 1 && (
                <div className="prt-void-who">
                  {blocked.slice(0, 6).map((e) => (
                    <a key={e.id} className="prt-void-chip" href={fileOf(e.id)} target="_blank" rel="noreferrer">
                      <Face row={e} className="round" />
                      {e.short}
                      <i>No pay rate</i>
                      <span className="sr"> (opens their file in a new tab)</span>
                    </a>
                  ))}
                  {blocked.length > 6 && <span className="prt-void-more">and {blocked.length - 6} more</span>}
                </div>
                )}
                {blocked.length === 1 && (
                  <a className="bbtn primary" href={fileOf(blocked[0].id)} target="_blank" rel="noreferrer">
                    Open {blocked[0].first}’s file
                    <Ext />
                    <span className="sr"> (opens in a new tab)</span>
                  </a>
                )}
                <small className="prt-void-hint">{blocked.length === 1 ? "Their file opens" : "Each file opens"} in a new tab. When you come back here, this page reads the rate again.</small>
              </div>
            )}
            {lines.length > 0 && !shown.length && (
              <div className="prt-void small">
                <b>No {filter.toLowerCase()} pay lines</b>
                <button type="button" className="bbtn" onClick={() => setFilter("all")}>
                  Show all earnings
                </button>
              </div>
            )}
          </div>
        </section>
      )}

      {step === 2 && (
        <section className="edt-card prt-card">
          <div className="prt-intro">
            <h3 ref={heading} tabIndex={-1}>
              Confirm rate changes
            </h3>
            <p>Check each new rate before you apply it.</p>
          </div>
          {state.error && (
            <p className="auth-msg bad prt-msg" role="alert">
              {state.error}
            </p>
          )}
          <div className="prt-bar info">
            <Duo name="info" size={18} stroke={2} />
            <p>
              These rates apply to all new pay runs.
              {changing.some((r) => r.inRun) && " A pay run is open: anyone in it whose rate changes is un-confirmed there, and the run goes back to draft so their pay can be checked."}
            </p>
          </div>
          {kept.length > 0 && (
            <div className="prt-bar warn" role="status">
              <Duo name="alert" size={18} stroke={2} />
              <p>
                <b>No change for {kept.length === 1 ? kept[0].name : `${kept.length} employees`}.</b>{" "}
                {kept.length === 1
                  ? "The new rate is the same as the current rate. Go back to change it, or confirm to keep it."
                  : "Their new rates are the same as their current rates. Go back to change them, or confirm to keep them."}
              </p>
              <button type="button" disabled={pending} onClick={() => changeRate(kept[0].id)}>
                {kept.length === 1 ? "Change rate" : "Change rates"}
              </button>
            </div>
          )}
          <div className="prt-table review" role="table" aria-label="Rate changes to confirm">
            <div className="prt-row head" role="row">
              <span role="columnheader" aria-sort={zToA ? "descending" : "ascending"}>
                <button type="button" className="prt-sort" onClick={() => setZToA(!zToA)} title={zToA ? "Sorted Z to A" : "Sorted A to Z"}>
                  Employee
                  <Svg d={SORT} size={13} stroke={2} />
                </button>
              </span>
              <span role="columnheader">Classification</span>
              <span role="columnheader">Earnings name</span>
              <span role="columnheader">Earnings category</span>
              <span role="columnheader" className="r">
                Current rate
              </span>
              <span role="columnheader" className="r">
                New rate
              </span>
              <span role="columnheader" className="r">
                Change
              </span>
            </div>
            {reviewing.map((r) => (
              <div key={r.id} className="prt-row" role="row">
                <span className="prt-who" role="cell">
                  <Face row={r} className="round" />
                  <b>{r.short}</b>
                </span>
                <span role="cell" data-label="Classification">
                  {r.cls || <em className="prt-unset">Not set</em>}
                </span>
                <span role="cell" data-label="Earnings name">
                  {earningsName(r.basis)}
                </span>
                <span role="cell" data-label="Earnings category">
                  <span className="prt-cat">{EARNINGS_CATEGORY}</span>
                </span>
                <span className="prt-now num r" role="cell" data-label="Current rate">
                  {rateOf(r.basis, r.rate)}
                </span>
                <span className="prt-next num r" role="cell" data-label="New rate">
                  {r.next !== null && rateOf(r.basis, r.next)}
                </span>
                <span className="prt-chg num r" role="cell" data-label="Change">
                  {r.next !== null && <Change from={r.rate} to={r.next} />}
                </span>
              </div>
            ))}
            <p className="prt-tfoot">
              <b>{count(reviewing.length, "pay line")}</b> for {count(reviewing.length, "employee")}
            </p>
          </div>
        </section>
      )}

      {step === 3 && done && (
        <section className="edt-card prt-done">
          <span className="prt-done-ok" aria-hidden="true">
            <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 12.5l4.5 4.5L19 7.5" pathLength={1} />
            </svg>
          </span>
          <h3 ref={heading} tabIndex={-1}>
            {doneChanged.length ? "Rates updated" : "No rates changed"}
          </h3>
          <p role="status">
            {doneChanged.length
              ? `${count(doneChanged.length, "rate")} updated for ${count(doneChanged.length, "employee")}. Changes are effective immediately.${doneKept ? ` ${count(doneKept, "rate")} stayed the same.` : ""}`
              : `${count(doneKept, "rate")} confirmed for ${count(doneKept, "employee")}, the same as before. Nothing was changed.`}
            {doneChanged.some((l) => l.inRun) && " The open pay run is back in draft: check their pay there."}
          </p>
          <ul className="prt-done-list" aria-label="Pay lines confirmed">
            {done.map((l) => (
              <li key={l.id}>
                <Face row={l} />
                <span className="prt-done-who">
                  <b>{l.name}</b>
                  <small>{earningsName(l.basis)}</small>
                </span>
                <span className="prt-done-amt num">
                  <b>{rateOf(l.basis, l.to)}</b>
                  <small>{payRateChange(l.from, l.to)} change</small>
                </span>
              </li>
            ))}
          </ul>
          <div className="prt-done-foot">
            <button type="button" className="bbtn" onClick={() => downloadSummary(done)}>
              <Duo name="download" size={17} line />
              Download summary
            </button>
            <Link href={listHref} className="bbtn primary">
              Back to employees
            </Link>
          </div>
        </section>
      )}

      {step < 3 && (
        <div className="edt-card prt-foot">
          {step === 0 ? (
            <div className="prt-for">
              <span className="prt-faces">
                {employees.slice(0, 3).map((e) => (
                  <Face key={e.id} row={e} />
                ))}
              </span>
              <span>
                <small>Updating {one ? "pay rate" : "pay rates"} for</small>
                <b>{one ? one.name : `${employees.length} employees`}</b>
              </span>
            </div>
          ) : (
            <button type="button" className="bbtn" disabled={pending} onClick={() => go(step - 1)}>
              Back
            </button>
          )}
          {step > 0 && (
            <p className={refused ? "bad" : undefined} role="status">
              {footLine}
            </p>
          )}
          {step === 0 && (
            <>
              <Link href={listHref} className="bbtn">
                Cancel
              </Link>
              <button type="button" className="bbtn primary" onClick={() => go(1)}>
                Next
                <Duo name="arrowr" size={17} stroke={2.3} />
              </button>
            </>
          )}
          {step === 1 &&
            (lines.length ? (
              <button type="button" className="bbtn primary" onClick={toReview}>
                Next
                <Duo name="arrowr" size={17} stroke={2.3} />
              </button>
            ) : (
              <Link href={listHref} className="bbtn primary">
                Back to employees
              </Link>
            ))}
          {step === 2 && (
            <button type="button" className="bbtn primary" disabled={pending} onClick={send}>
              {pending ? "Applying…" : "Confirm and apply changes"}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
