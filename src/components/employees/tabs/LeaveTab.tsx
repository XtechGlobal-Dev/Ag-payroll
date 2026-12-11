"use client";

import { useState } from "react";
import {
  ACCRUAL_METHODS, dayHours, hours as showHours, LEAVE_STAGE_LABEL, leaveBalance, leaveDatesText, leaveLabel, leaveStage, paidHours, yearlyHours,
  type LeavePerson, type LeaveRequest, type LeaveStage, type LeaveTypeOn,
} from "@server/payroll";
import { useMenu } from "@/components/employees/NewEmployeeButton";
import { CHEVRON, Svg, Tile } from "@/components/employees/PersonalFields";
import { canChange, four, LeaveRow, lookOf, PayLate, RequestDialog, tenth, totalHours, ViewRequest, type LeaveOp } from "@/components/leave/leave-kit";
import { Duo } from "@/components/ui/duo-icons";
import { Ask, Dialog, Empty, Locked, Pick, Problem, Text, useOp, type TabProps } from "./kit";

const STAGES: readonly LeaveStage[] = ["review", "upcoming", "unpaid", "taken", "rejected"];
/** These have a chip only while something is in them. */
const SOMETIMES: readonly LeaveStage[] = ["review", "unpaid", "rejected"];

/**
 * Leave (as Xero's; its look is the user's design image of 2026-12-11): the balances with Assign leave type, and
 * the requests with New request, a search, a chip for each status and a list of leave types. A balance opens its
 * leave type. Balances build up with each confirmed pay run and approved leave goes into the pay run for its dates
 * (server/payroll/leave-book.ts, bring-in.ts), which the note under the balances says. The requests' rows and
 * pop-ups are the business's Leave page's too (`leave-kit.tsx`).
 */
export function LeaveTab({ file, run, canEdit, today, say, payrollHref, state }: TabProps & { payrollHref: string; /** The business's, "NSW". */ state: string }) {
  const { leave, pay, employment, slips } = file.tabs;
  /** Them, as the pop-ups shared with the business's Leave page want them. */
  const me: LeavePerson = { id: file.entry.id, name: file.entry.name, first: file.entry.first, last: file.entry.last, photo: "", active: true, leave, pay, slips, schedule: file.tabs.schedule, holidayDates: file.tabs.holidayDates };
  const sendOp: LeaveOp = (_id, name, data) => run(name, data);
  const [viewing, setViewing] = useState<LeaveRequest | null>(null);
  const [type, setType] = useState<LeaveTypeOn | "new" | null>(null);
  const [request, setRequest] = useState<{ kind: "leave" | "cash"; old?: LeaveRequest } | null>(null);
  const [rejecting, setRejecting] = useState<LeaveRequest | null>(null);
  const [paying, setPaying] = useState<LeaveRequest | null>(null);
  const [q, setQ] = useState("");
  const [byType, setByType] = useState("");
  const [byStage, setByStage] = useState<LeaveStage | "">("");
  const add = useMenu();
  const op = useOp(run, say);

  const stageOf = (r: LeaveRequest) => leaveStage(r, today, slips);
  const count = (s: LeaveStage) => leave.requests.filter((r) => stageOf(r) === s).length;
  // the last one going takes its filter with it
  const chips = STAGES.filter((s) => !SOMETIMES.includes(s) || count(s) > 0);
  const stage = byStage && chips.includes(byStage) ? byStage : "";
  const kinds = [...new Set(leave.requests.map((r) => r.key))];
  const kind = kinds.some((k) => k === byType) ? byType : "";
  const needle = q.trim().toLowerCase();
  const rows = leave.requests.filter(
    (r) => (!kind || r.key === kind) && (!stage || stageOf(r) === stage) && (!needle || `${leaveLabel(r)} ${r.kind === "cash" ? "cash out" : ""} ${r.desc} ${leaveDatesText(r.start, r.end)}`.toLowerCase().includes(needle)),
  );
  /** Coming leave: the soonest first. What is over: the latest first. */
  const groups = STAGES.map((s) => {
    const list = rows.filter((r) => stageOf(r) === s);
    return [s, list.sort((a, b) => (s === "upcoming" || s === "review" ? 1 : -1) * a.start.localeCompare(b.start))] as const;
  }).filter(([, list]) => list.length);

  /** How a balance grows, in a line. */
  const grows = (t: LeaveTypeOn): string => {
    if (t.key === "lsl") return `Set by ${(/^[A-Z]+$/.test(employment.holiday) && employment.holiday) || state || "state"} long service leave rules`;
    const n = yearlyHours(t, pay);
    return n > 0 ? `Builds up ${showHours(n)} hours a year` : t.method === "manual" ? `${showHours(t.hours)} hours each pay` : "Doesn't build up by itself";
  };

  return (
    <>
      <div className="edt-card">
        <div className="edt-card-h edt-head">
          <h3 className="edt-h4">
            <Tile icon="sun" tone="amber" />
            Leave balances
          </h3>
          {canEdit && (
            <button type="button" className="bbtn" onClick={() => setType("new")}>
              <Duo name="tag" size={16} />
              Assign leave type
            </button>
          )}
        </div>
        <div className="lv-top">
          {leave.types.length ? (
            <div className="lv-bals">
              {leave.types.map((t) => {
                const n = leaveBalance(leave.types, leave.requests, t.key, today, pay, "", slips) ?? 0;
                const label = leaveLabel(t);
                const [icon, tone] = lookOf(t.key);
                return (
                  <button key={t.key} type="button" className={`lv-bal${n < 0 ? " neg" : ""}`} disabled={!canEdit} title={canEdit ? `Edit ${label.toLowerCase()}` : undefined} onClick={() => setType(t)}>
                    <Tile icon={icon} tone={tone} />
                    <span className="lv-bal-t">
                      <span className="lv-bal-n">{label}</span>
                      <b className="num">
                        {showHours(n)} <em>hours</em>
                      </b>
                      <span className="lv-bal-d">About {tenth(n / dayHours(pay))} days</span>
                      <small>{grows(t)}</small>
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="lv-none">{canEdit ? "No leave types yet. Assign one to keep its balance and take leave from it." : "No leave types yet."}</p>
          )}
          <p className="lv-note">
            <Duo name="info" size={17} />
            <span>
              Balances go up with each confirmed pay run and down with approved leave. Approved leave goes into the <a href={payrollHref}>pay run</a> for its dates by itself.
            </span>
          </p>
        </div>
      </div>

      <div className="edt-card" aria-busy={op.busy}>
        <div className="edt-card-h edt-head">
          <h3 className="edt-h4">
            <Tile icon="cal" tone="green" />
            Leave
          </h3>
          {canEdit && (
            <div className="et-menu" ref={add.wrap}>
              <button ref={add.button} type="button" className="bbtn primary lv-new" aria-haspopup="menu" aria-expanded={add.open} onClick={() => add.setOpen(!add.open)}>
                <Duo name="plus" size={16} stroke={2.2} />
                New request
                <Svg d={CHEVRON} size={14} stroke={2.4} />
              </button>
              {add.open && (
                <div ref={add.list} className="ov-menu emp-opts slim" role="menu">
                  {([["leave", "Leave"], ["cash", "Cash out leave"]] as const).map(([k, label]) => (
                    <button key={k} type="button" role="menuitem" className="emp-opt" onClick={() => (add.setOpen(false), setRequest({ kind: k }))}>
                      <b>{label}</b>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {!leave.requests.length ? (
          <Empty icon={<Duo name="sun" size={26} line />} title="No leave yet" text={canEdit ? "Leave you approve for them is listed here." : "Approved leave is listed here."} />
        ) : (
          <div className="lv-body">
            {!rejecting && <Problem error={op.error} />}
            <div className="lv-tools">
              <div className="dir-search edt-find">
                <Duo name="search" size={17} line />
                <input type="search" aria-label="Search leave" placeholder="Search by type or note" value={q} onChange={(ev) => setQ(ev.target.value)} />
              </div>
              <div className="lv-chips" role="group" aria-label="Show">
                {(["", ...chips] as const).map((s) => (
                  <button key={s} type="button" aria-pressed={stage === s} onClick={() => setByStage(s)}>
                    {s ? LEAVE_STAGE_LABEL[s] : "All"}
                    <span className="num">{s ? count(s) : leave.requests.length}</span>
                  </button>
                ))}
              </div>
              <select className="inv-input inv-select" aria-label="Leave type" value={kind} onChange={(ev) => setByType(ev.target.value)}>
                <option value="">All leave types</option>
                {kinds.map((k) => (
                  <option key={k} value={k}>
                    {leaveLabel(leave.requests.find((r) => r.key === k) ?? { key: k })}
                  </option>
                ))}
              </select>
            </div>
            {!groups.length && <Empty title="Nothing matches" text="Change the search, the status or the leave type." />}
            {groups.map(([s, list]) => (
              <section key={s} className="lv-group">
                <h4>
                  {LEAVE_STAGE_LABEL[s]}
                  <small>
                    {list.length === 1 ? "1 request" : `${list.length} requests`}, {showHours(totalHours(list))} hours
                  </small>
                  {s === "review" && canEdit && list.length > 1 && !stage && !kind && !needle && (
                    <button type="button" className="lv-all" disabled={op.busy} onClick={() => op.send("leave-approve-all", {})}>
                      Approve all
                    </button>
                  )}
                </h4>
                {s === "unpaid" && <p className="lv-why">These dates are over and no confirmed pay run has paid them yet.</p>}
                <ul>
                  {list.map((r) => (
                    <LeaveRow
                      key={r.id}
                      r={r}
                      stage={s}
                      stageLabel={LEAVE_STAGE_LABEL[s]}
                      today={today}
                      paid={paidHours(r, slips)}
                      canEdit={canEdit}
                      busy={op.busy}
                      onOpen={() => (canEdit && canChange(r, me) ? setRequest({ kind: r.kind, old: r }) : setViewing(r))}
                      onApprove={() => op.send("leave-approve", { id: r.id })}
                      onReject={() => setRejecting(r)}
                      inRun={leave.inRun[r.id] ?? 0}
                      due={leave.due}
                      onLate={(on) => (on ? setPaying(r) : op.send("leave-late", { id: r.id, on }))}
                    />
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>

      {type && <TypeDialog old={type === "new" ? null : type} file={file} run={run} say={say} onClose={() => setType(null)} />}
      {request && <RequestDialog kind={request.kind} old={request.old} person={me} run={sendOp} say={say} today={today} onReject={request.old ? () => (setRequest(null), setRejecting(request.old!)) : undefined} onClose={() => setRequest(null)} />}
      {viewing && <ViewRequest r={viewing} stage={stageOf(viewing)} person={me} onClose={() => setViewing(null)} />}
      {rejecting && (
        <Ask
          title="Reject this leave?"
          text={`${leaveLabel(rejecting)}, ${leaveDatesText(rejecting.start, rejecting.end)}.${rejecting.status === "approved" ? ` The ${showHours(rejecting.total)} hours go back to their balance.` : ""}`}
          yes={op.busy ? "Rejecting…" : "Reject"}
          busy={op.busy}
          error={op.error}
          onYes={() => op.send("leave-reject", { id: rejecting.id }, () => setRejecting(null))}
          onClose={() => (op.clear(), setRejecting(null))}
        />
      )}
      {paying && <PayLate who={me.name} r={paying} busy={op.busy} error={op.error} onYes={() => op.send("leave-late", { id: paying.id, on: true }, () => setPaying(null))} onClose={() => (op.clear(), setPaying(null))} />}
    </>
  );
}

/** Assign leave type, or (with `old`) change one they have. */
function TypeDialog({ old, file, run, say, onClose }: Pick<TabProps, "file" | "run" | "say"> & { old: LeaveTypeOn | null; onClose: () => void }) {
  const { leave, pay } = file.tabs;
  const op = useOp(run, say);
  const [key, setKey] = useState<string>(old?.key ?? "");
  const [method, setMethod] = useState<string>(old?.method ?? "");
  const [hrs, setHrs] = useState(old?.hours ? String(old.hours) : "");
  const [fullWeek, setFullWeek] = useState(String(old?.fullWeek || 38));
  const [opening, setOpening] = useState(old ? String(old.opening) : "");
  const [payOut, setPayOut] = useState(old?.payOut ? "y" : "n");
  const free = leave.kinds.filter((t) => !t.off && !leave.types.some((x) => x.key === t.key) && !(pay.type === "cas" && t.noCasual));
  const info = leave.kinds.find((t) => t.key === key);
  /** A type starts with the hours a year Payroll settings gives it. */
  const pick = (k: string) => {
    setKey(k);
    const year = leave.kinds.find((t) => t.key === k)?.hours ?? 0;
    if (year > 0) {
      setHrs(String(year));
      if (!method) setMethod("ordinary");
    }
  };
  /** The opening balance as a number; NaN until one is typed. */
  const open = opening.trim() ? Number(opening.replace("−", "-").replace(/[\s,]/g, "")) : NaN;
  return (
    <Dialog
      title={old ? `Edit ${(info?.label ?? "leave type").toLowerCase()}` : "Assign leave type"}
      onClose={onClose}
      busy={op.busy}
      foot={
        <>
          {old && (
            <button type="button" className="bbtn danger et-left" disabled={op.busy} onClick={() => op.send("leave-type-remove", { key }, onClose)}>
              Remove
            </button>
          )}
          <button type="button" className="bbtn" disabled={op.busy} onClick={onClose}>
            Close
          </button>
          <button type="button" className="bbtn primary" disabled={op.busy} onClick={() => op.send("leave-type", { key, method, hours: hrs, fullWeek, opening, payOut: payOut === "y", edit: !!old }, onClose)}>
            {op.busy ? "Saving…" : "Save"}
          </button>
        </>
      }
    >
      <div className="et-form" ref={op.root}>
        <Problem error={op.error} />
        {!old && <Pick label="Leave" tip="Leave they already have isn't listed. Casuals don't get annual, personal or paid compassionate leave." none="Please select" options={free.map((t) => [t.key, t.label] as const)} value={key} onChange={pick} error={op.errors.key} hint={info ? `Leave category: ${info.paid ? "paid" : "unpaid"} leave` : undefined} />}
        <Pick label="Leave calculation method" tip="How their balance builds up. Based on ordinary earnings gives a part-timer their share of a full-time employee's leave." none="Please select" options={ACCRUAL_METHODS} value={method} onChange={setMethod} error={op.errors.method} />
        {method !== "none" && (
          <Text
            label={method === "fixed" ? "Hours of leave accrued annually" : method === "manual" ? "Hours of leave accrued each pay period" : "Hours of leave accrued annually by a full-time employee"}
            tip={method === "manual" ? "Each confirmed pay run adds this many hours." : "152 hours is four weeks of a 38-hour week."}
            inputMode="decimal"
            value={hrs}
            onChange={setHrs}
            error={op.errors.hours}
          />
        )}
        {method === "ordinary" && <Text label="Hours worked each week by a full-time employee" tip="A part-timer's own weekly hours are compared with these." inputMode="decimal" value={fullWeek} onChange={setFullWeek} error={op.errors.fullWeek} />}
        <div className="et-two">
          <Text label="Opening balance" tip="The hours they have as of today. Leave builds up from here." inputMode="text" value={opening} onChange={setOpening} error={op.errors.opening} />
          <Locked label="Hours" value={Number.isFinite(open) ? `${four(open)} hours, ${tenth(open / dayHours(pay))} ${Math.abs(open / dayHours(pay)) === 1 ? "day" : "days"}` : ""} />
        </div>
        <Pick label="On termination unused balance is:" options={[["n", "Not paid out"], ["y", "Paid out"]]} value={payOut} onChange={setPayOut} tip="Kept on file. Final pays aren't worked out for you." />
      </div>
    </Dialog>
  );
}
