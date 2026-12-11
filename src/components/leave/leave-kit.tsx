"use client";

import { useState } from "react";
import {
  dayHours, dayMonthYear, hours as showHours, initials, LEAVE_STAGE_LABEL, leaveBalance, leaveDatesText, leaveLabel, leavePage, leavePeriods, leaveWhen, paidHours, requestableTypes,
  type LeaveKey, type LeavePerson, type LeaveRequest, type LeaveStage,
} from "@server/payroll";
import { Ask, Day, Dialog, Locked, Note, Out, Pick, Problem, Text, useOp } from "@/components/employees/tabs/kit";
import { useMenu } from "@/components/employees/NewEmployeeButton";
import { type Tone } from "@/components/employees/PersonalFields";
import { Duo, type DuoName } from "@/components/ui/duo-icons";
import { Tip } from "@/components/ui/Tip";
import type { FormState } from "@/lib/form-state";

/** The parts the business's Leave page and an employee's Leave tab share (2026-12-11). */

/** The rules on cashing out annual leave. The Fair Work Commission, which Xero names, has no page about them. */
const CASH_OUT_RULES = "https://www.fairwork.gov.au/leave/annual-leave/cashing-out-annual-leave";

const PILL: Record<LeaveStage, string> = { review: "wait", upcoming: "ok", unpaid: "due", taken: "off", rejected: "bad" };
/** Each kind of leave has its own picture and colour, on its balance and on its requests. */
const LOOK: Partial<Record<LeaveKey, readonly [DuoName, Tone]>> = {
  al: ["sun", "amber"],
  pl: ["heart", "pink"],
  ucl: ["users", "sky"],
  csl: ["shield", "green"],
  cl: ["heart", "violet"],
  clu: ["heart", "grey"],
  lsl: ["award", "violet"],
  ul: ["clock", "grey"],
  ppl: ["child", "sky"],
  fdv: ["case", "grey"],
};
/** The firm's own leave types share one. */
export const lookOf = (key: LeaveKey): readonly [DuoName, Tone] => LOOK[key] ?? ["tag", "blue"];
export const four = (n: number): string => n.toLocaleString("en-AU", { maximumFractionDigits: 4 });
export const tenth = (n: number): string => n.toLocaleString("en-AU", { maximumFractionDigits: 1 });
export const totalHours = (list: readonly LeaveRequest[]): number => list.reduce((n, r) => n + r.total, 0);
export const leaveName = (r: LeaveRequest): string => leaveLabel(r);

/** An employee's photo, or their initials. */
export function Face({ name, photo }: { name: string; photo: string }) {
  return photo ? (
    // eslint-disable-next-line @next/next/no-img-element -- a small data URL
    <img className="emp-av" src={photo} alt="" width={32} height={32} />
  ) : (
    <span className="emp-av blue" aria-hidden="true">
      {initials(name)}
    </span>
  );
}

/** A row's "⋮" menu. */
export function RowMenu({ label, items }: { label: string; items: readonly (readonly [string, () => void])[] }) {
  const menu = useMenu();
  if (!items.length) return null;
  return (
    <div className="et-menu" ref={menu.wrap}>
      <button ref={menu.button} type="button" className="et-icon" aria-label={label} aria-haspopup="menu" aria-expanded={menu.open} onClick={() => menu.setOpen(!menu.open)}>
        <Duo name="dots" size={19} stroke={2.6} />
      </button>
      {menu.open && (
        <div ref={menu.list} className="ov-menu emp-opts slim" role="menu">
          {items.map(([text, go]) => (
            <button key={text} type="button" role="menuitem" className="emp-opt" onClick={() => (menu.setOpen(false), go())}>
              <b>{text}</b>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * One request in a list. With `person` (the business's page) the row is headed by their name, else by the leave.
 * Approve shows on one to review, and Pay in next run on one that is over and not paid; the menu has Edit and
 * Reject until it is paid or rejected, and View from then.
 */
export function LeaveRow({ r, stage, stageLabel, today, person, paid, inRun, due, canEdit, self, busy, onOpen, onApprove, onReject, onLate }: {
  r: LeaveRequest;
  stage: LeaveStage;
  /** The page's own word for the stage; leave out for no pill (a list whose heading says it). */
  stageLabel?: string;
  today: string;
  person?: LeavePerson;
  /** Hours of it in confirmed pay runs: some or all of it is settled, so it can't be changed. */
  paid: number;
  /** Hours of it in the open pay run. */
  inRun: number;
  /** The first day of the pay period to be paid next: leave from here on goes in by itself. */
  due: string;
  canEdit: boolean;
  /** The employee's own list: they can change or cancel it until it is answered. */
  self?: boolean;
  busy?: boolean;
  onOpen: () => void;
  onApprove: () => void;
  onReject: () => void;
  /** Puts one that was never paid in the next pay run, or takes it out. */
  onLate: (on: boolean) => void;
}) {
  const label = leaveName(r);
  const dates = leaveDatesText(r.start, r.end);
  const page = leavePage(r.start, r.end);
  const when = leaveWhen(r, today);
  const live = canEdit && (self ? stage === "review" : stage !== "rejected" && !(paid > 0));
  const unpaid = stage === "unpaid" && !self;
  const coming = r.start >= due;
  return (
    <li className={stage === "rejected" ? "off" : undefined}>
      <span className={`lv-page ${lookOf(r.key)[1]}`} aria-hidden="true">
        <small>{page.month}</small>
        <b className="num">{page.days}</b>
      </span>
      {person && <Face name={person.name} photo={person.photo} />}
      <span className="lv-text">
        <span className="lv-name">
          <button type="button" onClick={onOpen}>
            {person ? person.name : label}
          </button>
          {stageLabel && <span className={`emp-pill lv-pill ${PILL[stage]}`}>{stageLabel}</span>}
          {r.kind === "cash" && <span className="emp-pill lv-pill off">Cash out</span>}
        </span>
        <small>
          {person && <span>{label}</span>}
          <span>{dates}</span>
          {r.desc && <span>{r.desc}</span>}
          {paid > 0 && paid < r.total && <span>{showHours(paid)} h paid so far</span>}
        </small>
      </span>
      <span className="lv-end">
        {when && stage !== "taken" && when !== "Finished" && <span className={when === "On leave now" ? "lv-now" : undefined}>{when}</span>}
        {unpaid && (inRun > 0 || r.late || coming) && <span className="lv-now">{inRun > 0 ? "In the open pay run" : "In their next pay run"}</span>}
        <b className="num">{showHours(r.total)} h</b>
        {unpaid && canEdit && !r.late && !coming && !(inRun > 0) && (
          <button type="button" className="bbtn soft lv-approve" disabled={busy} onClick={() => onLate(true)}>
            Pay in next run
          </button>
        )}
        {stage === "review" && canEdit && !self && (
          <button type="button" className="bbtn soft lv-approve" disabled={busy} onClick={onApprove}>
            Approve
          </button>
        )}
      </span>
      <RowMenu label={`More for ${person ? `${person.name}, ` : ""}${label}, ${dates}`} items={[...(live ? ([["Edit", onOpen], [self ? "Cancel request" : "Reject", onReject]] as const) : ([["View", onOpen]] as const)), ...(canEdit && unpaid && r.late ? ([["Take out of the pay run", () => onLate(false)]] as const) : [])]} />
    </li>
  );
}

/** Asks before leave that was never paid goes in the next pay run. */
export function PayLate({ who, r, busy, error, onYes, onClose }: { who: string; r: LeaveRequest; busy: boolean; error?: string; onYes: () => void; onClose: () => void }) {
  return (
    <Ask
      title="Pay this leave in the next pay run?"
      calm
      text={`${who}: ${leaveName(r)}, ${leaveDatesText(r.start, r.end)}.${r.kind === "cash" ? "" : " Their ordinary hours in that run go down by the same hours. If they weren't paid for those days at the time, type the ordinary hours back in."}`}
      yes={busy ? "Adding…" : "Add to pay run"}
      busy={busy}
      error={error}
      onYes={onYes}
      onClose={onClose}
    />
  );
}

/** Whether a request can still be changed. */
export const canChange = (r: LeaveRequest, person: Pick<LeavePerson, "slips">): boolean => r.status !== "rejected" && !(paidHours(r, person.slips) > 0);

/** A request that can't be changed any more, or someone who can only look. */
export function ViewRequest({ r, stage, person, onClose }: { r: LeaveRequest; stage: LeaveStage; person: LeavePerson; onClose: () => void }) {
  const periods = r.kind === "leave" ? leavePeriods(person.schedule, r.start, r.end, 0) : [];
  const lines: [string, string][] = [
    ["Leave type", `${leaveName(r)}${r.kind === "cash" ? ", cashed out" : ""}`],
    [r.start === r.end ? "Date" : "Dates", leaveDatesText(r.start, r.end)],
    ...(r.desc ? ([["Description", r.desc]] as [string, string][]) : []),
    ["Status", LEAVE_STAGE_LABEL[stage]],
    ["Asked for", `${dayMonthYear(r.on)}, by ${r.by}`],
    ...(r.decidedBy ? ([[r.status === "rejected" ? "Rejected by" : "Approved by", `${r.decidedBy}${r.decidedOn ? `, ${dayMonthYear(r.decidedOn)}` : ""}`]] as [string, string][]) : []),
  ];
  return (
    <Dialog title={r.kind === "cash" ? "Cash out leave request" : "Leave request"} onClose={onClose} foot={<button type="button" className="bbtn primary" onClick={onClose}>Close</button>}>
      <div className="et-form">
        <div className="et-person">
          <span className="edt-lab">Employee</span>
          <b>{person.name}</b>
        </div>
        <div className="et-periods">
          {lines.map(([k, v]) => (
            <div key={k} className="et-line">
              <span>{k}</span>
              <b>{v}</b>
            </div>
          ))}
        </div>
        <div className="et-total">
          {periods.length > 1 &&
            periods.length === r.hours.length &&
            periods.map((p, i) => (
              <div key={p.start} className="et-line">
                <span>{p.label}</span>
                <span className="num">{four(r.hours[i])}</span>
              </div>
            ))}
          <div className="et-line">
            <span>Total hours</span>
            <span className="num">{four(r.total)}</span>
          </div>
        </div>
      </div>
    </Dialog>
  );
}

/** Sends a change to one employee's leave. */
export type LeaveOp = (employee: string, op: string, data: unknown) => Promise<FormState>;

/**
 * New leave request, New cash out leave request, or (with `old`) editing one. With `people` and no `person` it asks
 * whose it is first. "Save for review" leaves it under To review; Approve settles it there and then.
 */
export function RequestDialog({ kind, old, person: given, people = [], run, say, today, self, onReject, onClose }: {
  kind: "leave" | "cash";
  old?: LeaveRequest;
  person?: LeavePerson;
  people?: readonly LeavePerson[];
  run: LeaveOp;
  say: (msg: string) => void;
  today: string;
  /** The employee asking for their own: it is sent for approval, and only that. */
  self?: boolean;
  onReject?: () => void;
  onClose: () => void;
}) {
  const [who, setWho] = useState(given?.id ?? "");
  const person = given ?? people.find((p) => p.id === who);
  const op = useOp((name, data) => run(person?.id ?? "", name, data), say);
  const [key, setKey] = useState<string>(old?.key ?? "");
  const [desc, setDesc] = useState(old?.desc ?? "");
  const [start, setStart] = useState(old?.start ?? today);
  const [end, setEnd] = useState(old?.end ?? today);
  const cash = kind === "cash";
  const work = (p: LeavePerson | undefined, a: string, b: string) => (p ? leavePeriods(p.schedule, a, b, dayHours(p.pay), p.holidayDates) : []);
  const [hrs, setHrs] = useState<string[]>(old ? old.hours.map(String) : cash ? [""] : work(person, today, today).map((p) => String(p.hours)));
  const periods = work(person, start, cash ? start : end);
  /** New dates bring their own hours. */
  const dates = (a: string, b: string, p = person) => {
    const to = b < a ? a : b;
    setStart(a);
    setEnd(to);
    if (!cash) setHrs(a && to ? work(p, a, to).map((x) => String(x.hours)) : []);
  };
  const choose = (id: string) => {
    setWho(id);
    setKey("");
    op.clear();
    dates(start, end, people.find((p) => p.id === id));
  };
  const types = person?.leave.types ?? [];
  const options = person ? requestableTypes(types, person.pay.type === "cas", person.leave.kinds).filter((t) => !cash || (t.cash && types.some((x) => x.key === t.key))) : [];
  const total = Math.round(hrs.reduce((s, h) => s + (parseFloat(h) || 0), 0) * 10000) / 10000;
  const balance = (on: string) => (key && person ? leaveBalance(types, person.leave.requests, key as LeaveKey, on, person.pay, old?.id, person.slips) : null);
  const now = balance(today);
  const then = start ? balance(start) : null;
  const left = then === null ? null : Math.round((then - total) * 10000) / 10000;
  const waiting = old?.status === "requested";
  const send = (review: boolean) => op.send("leave-request", { id: old?.id ?? "", kind, key, desc, start, end, hours: hrs, review }, onClose);
  // public holidays in the dates, which take no leave
  const off = person && !cash && start && end ? person.holidayDates.filter((d) => d >= start && d <= end && ![0, 6].includes(new Date(`${d}T00:00:00Z`).getUTCDay())) : [];

  return (
    <Dialog
      title={old ? (cash ? "Edit cash out leave request" : "Edit leave request") : cash ? "New cash out leave request" : "New leave request"}
      onClose={onClose}
      busy={op.busy}
      foot={
        <>
          {onReject && (
            <button type="button" className="bbtn danger et-left" disabled={op.busy} onClick={onReject}>
              Reject
            </button>
          )}
          <button type="button" className="bbtn" disabled={op.busy} onClick={onClose}>
            Cancel
          </button>
          {!self && (!old || waiting) && (
            <button type="button" className="bbtn" disabled={op.busy || !key} onClick={() => send(true)}>
              {old ? "Save" : "Save for review"}
            </button>
          )}
          <button type="button" className="bbtn primary" disabled={op.busy || !key} onClick={() => send(!!self)}>
            {self ? (op.busy ? "Sending…" : old ? "Save" : "Send request") : op.busy ? "Saving…" : old && !waiting ? "Save" : "Approve"}
          </button>
        </>
      }
    >
      <div className="et-form" ref={op.root}>
        <Problem error={op.error} />
        {cash && (
          <Note>
            There are specific rules around cashing out leave. Before proceeding, check the rules on how they affect you and your employee with the <Out href={CASH_OUT_RULES}>Fair Work Ombudsman</Out>
          </Note>
        )}
        {self ? null : given ? (
          <div className="et-person">
            <span className="edt-lab">Employee</span>
            <b>{given.name}</b>
          </div>
        ) : (
          <Pick label="Employee" none="Choose an employee" options={people.filter((p) => p.active).map((p) => [p.id, p.name] as const)} value={who} onChange={choose} />
        )}
        {person &&
          (options.length ? (
            <Pick label="Leave type" none="Choose a type" options={options.map((t) => [t.key, t.label] as const)} value={key} onChange={setKey} error={op.errors.key} hint={types.length || self ? undefined : "Assign them annual or personal leave on their Leave tab to take it here"} />
          ) : (
            <Note tone="warn">They have no leave that can be cashed out. Assign annual leave on their Leave tab first.</Note>
          ))}
        {person && key && (
          <>
            {now !== null && (
              <div className="et-line head">
                <span>
                  Available balance <Tip text="Today's balance, after all approved leave" />
                </span>
                <b className="num">{four(now)} hours</b>
              </div>
            )}
            <Text label={self ? "Note for your approver" : "Description"} optional value={desc} onChange={setDesc} maxLength={120} />
            {cash ? (
              <>
                <Text label="Number of hours to cash out" inputMode="decimal" value={hrs[0] ?? ""} onChange={(x) => setHrs([x])} error={op.errors.hours} hint="To pay this out over more than one pay period, make a request for each" />
                <Day label="Date" value={start} onChange={(d) => dates(d, d)} today={today} error={op.errors.start} hint={periods[0] ? `Any day of the pay period it is paid in: the ${periods[0].label[0].toLowerCase()}${periods[0].label.slice(1)}` : "Any day of the pay period it is paid in"} />
              </>
            ) : (
              <>
                <div className="et-two">
                  <Day label="Start date" value={start} onChange={(d) => dates(d, end)} today={today} error={op.errors.start} />
                  <Day label="End date" value={end} onChange={(d) => dates(start, d)} today={today} min={start || undefined} error={op.errors.end} />
                </div>
                {off.length > 0 && (
                  <Note>
                    {off.length === 1 ? `${dayMonthYear(off[0])} is a public holiday` : `${off.length} of these days are public holidays`}, so no leave is taken then.
                  </Note>
                )}
                {periods.length > 0 && (
                  <div className="et-periods">
                    <div className="et-line head">
                      <span>Pay period</span>
                      <span>Hours</span>
                    </div>
                    {periods.map((p, i) => (
                      <label key={p.start} className="et-line">
                        <span>{p.label}</span>
                        <input className={`inv-input num${op.errors.hours ? " invalid" : ""}`} inputMode="decimal" autoComplete="off" aria-invalid={op.errors.hours ? true : undefined} value={hrs[i] ?? ""} onChange={(ev) => setHrs(periods.map((_, j) => (j === i ? ev.target.value : (hrs[j] ?? ""))))} />
                      </label>
                    ))}
                    {op.errors.hours && <span className="inv-err">{op.errors.hours[0]}</span>}
                  </div>
                )}
              </>
            )}
            <div className="et-total">
              {then !== null && (
                <div className="et-line">
                  <span>Estimated balance on start date</span>
                  <span className="num">{four(then)}</span>
                </div>
              )}
              <div className="et-line">
                <span>Total request</span>
                <span className="num">{four(total)}</span>
              </div>
              {left !== null && left >= 0 && (
                <div className="et-line">
                  <span>{old && !waiting ? "Balance if saved" : "Balance if approved"}</span>
                  <span className="num">{four(left)}</span>
                </div>
              )}
              {old?.status === "approved" && old.decidedBy && (
                <div className="et-line">
                  <span>Approved by</span>
                  <span>{old.decidedBy}</span>
                </div>
              )}
              {left !== null && left < 0 && (
                <Note tone="warn">
                  {old && !waiting ? "Saving" : "Approving"} this would result in a negative balance of <b className="num">{four(left)}</b> hours on <b>{dayMonthYear(start)}</b>.
                </Note>
              )}
            </div>
          </>
        )}
        {!person && !given && <Locked label="Leave type" value="Choose an employee first" />}
      </div>
    </Dialog>
  );
}
