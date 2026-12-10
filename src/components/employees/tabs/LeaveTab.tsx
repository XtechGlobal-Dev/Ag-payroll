"use client";

import { useState } from "react";
import {
  ACCRUAL_METHODS, dayHours, dayMonthYear, hours as showHours, LEAVE_STAGE_LABEL, LEAVE_TYPES, leaveBalance, leaveDates, leaveInfo, leavePeriods, leaveStage, requestableTypes,
  type LeaveKey, type LeaveRequest, type LeaveStage, type LeaveTypeOn,
} from "@server/payroll";
import { useMenu } from "@/components/employees/NewEmployeeButton";
import { CHEVRON, Svg } from "@/components/employees/PersonalFields";
import { Duo } from "@/components/ui/duo-icons";
import { Tip } from "@/components/ui/Tip";
import { Ask, Day, Dialog, Empty, Note, Pick, Problem, Text, useOp, type TabProps } from "./kit";

type Sort = "new" | "old" | "status";
const SORTS: readonly (readonly [Sort, string])[] = [["status", "Status"], ["new", "Newest first"], ["old", "Oldest first"]];
const STAGES: readonly LeaveStage[] = ["upcoming", "taken", "rejected"];
const four = (n: number): string => n.toLocaleString("en-AU", { maximumFractionDigits: 4 });

/**
 * Leave (as Xero's): the balances with Assign leave type, and the requests with New request, a search, a filter
 * and a sort. A balance opens its leave type. Balances are an estimate by the calendar and a request doesn't put
 * hours in a pay run (server/payroll/leave-book.ts), which the note at the foot says.
 */
export function LeaveTab({ file, run, canEdit, today, say, payrollHref }: TabProps & { payrollHref: string }) {
  const { leave, pay } = file.tabs;
  const [type, setType] = useState<LeaveTypeOn | "new" | null>(null);
  const [request, setRequest] = useState<{ kind: "leave" | "cash"; old?: LeaveRequest } | null>(null);
  const [rejecting, setRejecting] = useState<LeaveRequest | null>(null);
  const [q, setQ] = useState("");
  const [byType, setByType] = useState("");
  const [byStage, setByStage] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [sort, setSort] = useState<Sort>("status");
  const add = useMenu();
  const filter = useMenu();
  const op = useOp(run, say);

  const filters = [byType, byStage, from, to].filter(Boolean).length;
  const needle = q.trim().toLowerCase();
  const rows = leave.requests
    .filter((r) => (!byType || r.key === byType) && (!byStage || leaveStage(r, today) === byStage) && (!from || r.end >= from) && (!to || r.start <= to))
    .filter((r) => !needle || `${leaveInfo(r.key)?.label} ${r.desc} ${leaveDates(r.start, r.end)}`.toLowerCase().includes(needle))
    .sort((a, b) => (sort === "old" ? 1 : -1) * (a.start < b.start ? -1 : a.start > b.start ? 1 : 0));
  const groups: [string, LeaveRequest[]][] = sort === "status" ? STAGES.map((s) => [LEAVE_STAGE_LABEL[s], rows.filter((r) => leaveStage(r, today) === s)]) : [["", rows]];

  return (
    <div className="edt-card" aria-busy={op.busy}>
      <div className="edt-card-h edt-head">
        <h3>Leave balances</h3>
        {canEdit && (
          <button type="button" className="bbtn" onClick={() => setType("new")}>
            Assign leave type
          </button>
        )}
      </div>
      {leave.types.length ? (
        <div className="et-bals">
          {leave.types.map((t) => {
            const n = leaveBalance(leave.types, leave.requests, t.key, today, pay) ?? 0;
            const label = leaveInfo(t.key)?.label ?? t.key;
            return (
              <button key={t.key} type="button" className={`et-bal${n < 0 ? " neg" : ""}`} disabled={!canEdit} title={canEdit ? `Edit ${label.toLowerCase()}` : undefined} onClick={() => setType(t)}>
                <small>{label}</small>
                <b className="num">
                  {showHours(n)} <em>hours</em>
                </b>
              </button>
            );
          })}
        </div>
      ) : (
        <p className="et-none">{canEdit ? "No leave types yet. Assign one to keep its balance and take leave from it." : "No leave types yet."}</p>
      )}

      <div className="edt-card-h edt-head et-mid">
        <h3>Leave</h3>
        {canEdit && (
          <div className="et-menu" ref={add.wrap}>
            <button ref={add.button} type="button" className="bbtn primary" aria-haspopup="menu" aria-expanded={add.open} onClick={() => add.setOpen(!add.open)}>
              New request
              <Svg d={CHEVRON} size={14} stroke={2.4} />
            </button>
            {add.open && (
              <div ref={add.list} className="ov-menu emp-opts slim" role="menu">
                {([["leave", "Leave"], ["cash", "Cash out leave"]] as const).map(([kind, label]) => (
                  <button key={kind} type="button" role="menuitem" className="emp-opt" onClick={() => (add.setOpen(false), setRequest({ kind }))}>
                    <b>{label}</b>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {leave.requests.length > 0 && (
        <div className="et-tools">
          <div className="dir-search">
            <Duo name="search" size={17} line />
            <input type="search" aria-label="Search leave" placeholder="Search" value={q} onChange={(ev) => setQ(ev.target.value)} />
          </div>
          <div className="et-menu" ref={filter.wrap}>
            <button ref={filter.button} type="button" className={`bbtn${filters ? " soft" : ""}`} aria-expanded={filter.open} onClick={() => filter.setOpen(!filter.open)}>
              <Duo name="funnel" size={16} line />
              {filters ? `Filter (${filters})` : "All"}
            </button>
            {filter.open && (
              <div className="ov-menu et-filter" role="group" aria-label="Filter by">
                <Pick label="Type" none="All types" options={[...new Set(leave.requests.map((r) => r.key))].map((k) => [k, leaveInfo(k)?.label ?? k] as const)} value={byType} onChange={setByType} />
                <Pick label="Status" none="All" options={STAGES.map((s) => [s, LEAVE_STAGE_LABEL[s]] as const)} value={byStage} onChange={setByStage} />
                <Pick label="Year" none="Any date" options={[...new Set(leave.requests.map((r) => r.start.slice(0, 4)))].sort().map((y) => [y, y] as const)} value={from.slice(0, 4)} onChange={(y) => (setFrom(y ? `${y}-01-01` : ""), setTo(y ? `${y}-12-31` : ""))} />
                <button type="button" className="inv-link" disabled={!filters} onClick={() => (setByType(""), setByStage(""), setFrom(""), setTo(""))}>
                  Clear filters
                </button>
              </div>
            )}
          </div>
          <select className="inv-input inv-select et-sort" aria-label="Sort by" value={sort} onChange={(ev) => setSort(ev.target.value as Sort)}>
            {SORTS.map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
        </div>
      )}

      {!leave.requests.length ? (
        <Empty icon={<Duo name="sun" size={26} line />} title="No leave yet" text={canEdit ? "Leave you approve for them is listed here." : "Approved leave is listed here."} />
      ) : !rows.length ? (
        <Empty title="Nothing matches" text="Change the search or the filter." />
      ) : (
        <div className="et-leaves">
          {groups
            .filter(([, list]) => list.length)
            .map(([label, list]) => (
              <section key={label}>
                {label && <h4>{label}</h4>}
                <ul className="et-rows">
                  {list.map((r) => (
                    <LeaveRow key={r.id} r={r} today={today} canEdit={canEdit} onEdit={() => setRequest({ kind: r.kind, old: r })} onReject={() => setRejecting(r)} />
                  ))}
                </ul>
              </section>
            ))}
        </div>
      )}

      <p className="et-foot">
        Balances are an estimate: the opening balance and what has accrued since, less approved leave. Pay runs don&apos;t read this list, so enter leave taken on the <a href={payrollHref}>pay run</a>&apos;s Leave step too.
      </p>

      {type && <TypeDialog old={type === "new" ? null : type} file={file} run={run} say={say} onClose={() => setType(null)} />}
      {request && <RequestDialog kind={request.kind} old={request.old} file={file} run={run} say={say} today={today} onReject={request.old && request.old.status === "approved" ? () => (setRequest(null), setRejecting(request.old!)) : undefined} onClose={() => setRequest(null)} />}
      {rejecting && (
        <Ask
          title="Reject this leave?"
          text={`${leaveInfo(rejecting.key)?.label}, ${leaveDates(rejecting.start, rejecting.end)}. The ${showHours(rejecting.total)} hours go back to their balance.`}
          yes={op.busy ? "Rejecting…" : "Reject"}
          busy={op.busy}
          error={op.error}
          onYes={() => op.send("leave-reject", { id: rejecting.id }, () => setRejecting(null))}
          onClose={() => setRejecting(null)}
        />
      )}
    </div>
  );
}

function LeaveRow({ r, today, canEdit, onEdit, onReject }: { r: LeaveRequest; today: string; canEdit: boolean; onEdit: () => void; onReject: () => void }) {
  const menu = useMenu();
  const stage = leaveStage(r, today);
  const live = canEdit && stage !== "rejected";
  const text = (
    <>
      <b>
        {leaveInfo(r.key)?.label}
        {r.kind === "cash" && <em> · Cash out</em>}
      </b>
      <small>
        {leaveDates(r.start, r.end)}
        {r.desc && ` · ${r.desc}`}
      </small>
    </>
  );
  return (
    <li className={stage === "rejected" ? "off" : undefined}>
      {live ? (
        <button type="button" className="et-row-text" onClick={onEdit}>
          {text}
        </button>
      ) : (
        <span className="et-row-text">{text}</span>
      )}
      <span className="num et-hours">{showHours(r.total)} hours</span>
      {live && (
        <div className="et-menu" ref={menu.wrap}>
          <button ref={menu.button} type="button" className="et-icon" aria-label={`More for ${leaveInfo(r.key)?.label}, ${leaveDates(r.start, r.end)}`} aria-haspopup="menu" aria-expanded={menu.open} onClick={() => menu.setOpen(!menu.open)}>
            <Duo name="dots" size={19} stroke={2.6} />
          </button>
          {menu.open && (
            <div ref={menu.list} className="ov-menu emp-opts slim" role="menu">
              <button type="button" role="menuitem" className="emp-opt" onClick={() => (menu.setOpen(false), onEdit())}>
                <b>Edit</b>
              </button>
              <button type="button" role="menuitem" className="emp-opt" onClick={() => (menu.setOpen(false), onReject())}>
                <b>Reject</b>
              </button>
            </div>
          )}
        </div>
      )}
    </li>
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
  const free = LEAVE_TYPES.filter((t) => !leave.types.some((x) => x.key === t.key) && !(pay.type === "cas" && t.noCasual));
  const info = leaveInfo(key);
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
        {!old && <Pick label="Leave" none="Please select" options={free.map((t) => [t.key, t.label] as const)} value={key} onChange={setKey} error={op.errors.key} hint={info ? `Leave category: ${info.paid ? "paid" : "unpaid"} leave` : undefined} />}
        <Pick label="Leave calculation method" none="Please select" options={ACCRUAL_METHODS} value={method} onChange={setMethod} error={op.errors.method} />
        {method === "fixed" && <Text label="Hours accrued annually" inputMode="decimal" value={hrs} onChange={setHrs} error={op.errors.hours} hint="152 hours is four weeks of a 38-hour week" />}
        {method === "manual" && <Text label="Hours each pay period" inputMode="decimal" value={hrs} onChange={setHrs} error={op.errors.hours} hint="Kept on file. The balance doesn't go up by itself: change the opening balance as they accrue it." />}
        {method === "ordinary" && (
          <div className="et-two">
            <Text label="Hours a full-time employee accrues a year" inputMode="decimal" value={hrs} onChange={setHrs} error={op.errors.hours} />
            <Text label="Hours a full-time employee works a week" inputMode="decimal" value={fullWeek} onChange={setFullWeek} error={op.errors.fullWeek} />
          </div>
        )}
        <div className="et-two">
          <Text label="Opening balance" unit="hours" inputMode="text" value={opening} onChange={setOpening} error={op.errors.opening} hint="As it stands today" placeholder="0" />
          <Pick label="On termination unused balance is" options={[["n", "Not paid out"], ["y", "Paid out"]]} value={payOut} onChange={setPayOut} tip="Kept on file. Final pays aren't worked out for you." />
        </div>
      </div>
    </Dialog>
  );
}

/** New leave request, New cash out leave request, or (with `old`) editing one. */
function RequestDialog({ kind, old, file, run, say, today, onReject, onClose }: Pick<TabProps, "file" | "run" | "say" | "today"> & { kind: "leave" | "cash"; old?: LeaveRequest; onReject?: () => void; onClose: () => void }) {
  const { leave, pay, schedule } = file.tabs;
  const op = useOp(run, say);
  const [key, setKey] = useState<string>(old?.key ?? "");
  const [desc, setDesc] = useState(old?.desc ?? "");
  const [start, setStart] = useState(old?.start ?? today);
  const [end, setEnd] = useState(old?.end ?? today);
  const perDay = dayHours(pay);
  const work = (a: string, b: string) => leavePeriods(schedule, a, b, perDay);
  const [hrs, setHrs] = useState<string[]>(old ? old.hours.map(String) : kind === "cash" ? [""] : work(today, today).map((p) => String(p.hours)));
  const cash = kind === "cash";
  const periods = work(start, cash ? start : end);
  /** New dates bring their own hours. */
  const dates = (a: string, b: string) => {
    const to = b < a ? a : b;
    setStart(a);
    setEnd(to);
    if (!cash) setHrs(a && to ? work(a, to).map((p) => String(p.hours)) : []);
  };
  const options = requestableTypes(leave.types, pay.type === "cas").filter((t) => !cash || (t.cash && leave.types.some((x) => x.key === t.key)));
  const total = Math.round(hrs.reduce((s, h) => s + (parseFloat(h) || 0), 0) * 10000) / 10000;
  const balance = (on: string) => (key ? leaveBalance(leave.types, leave.requests, key as LeaveKey, on, pay, old?.id) : null);
  const now = balance(today);
  const then = start ? balance(start) : null;
  const left = then === null ? null : Math.round((then - total) * 10000) / 10000;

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
          <button type="button" className="bbtn primary" disabled={op.busy || !key} onClick={() => op.send("leave-request", { id: old?.id ?? "", kind, key, desc, start, end, hours: hrs }, onClose)}>
            {op.busy ? "Saving…" : old ? "Save" : "Approve"}
          </button>
        </>
      }
    >
      <div className="et-form" ref={op.root}>
        <Problem error={op.error} />
        {cash && <Note>There are specific rules around cashing out leave. Before proceeding, check with the Fair Work Commission how they affect you and your employee.</Note>}
        <div className="et-person">
          <span className="edt-lab">Employee</span>
          <b>{file.entry.name}</b>
        </div>
        {options.length ? (
          <Pick label="Leave type" none="Choose a type" options={options.map((t) => [t.key, t.label] as const)} value={key} onChange={setKey} error={op.errors.key} />
        ) : (
          <Note tone="warn">They have no leave that can be cashed out. Assign annual leave first.</Note>
        )}
        {key && (
          <>
            {now !== null && (
              <div className="et-line head">
                <span>
                  Available balance <Tip text="Today's balance, after all approved leave" />
                </span>
                <b className="num">{four(now)} hours</b>
              </div>
            )}
            <Text label="Description" optional value={desc} onChange={setDesc} maxLength={120} />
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
              {left !== null && left < 0 && (
                <Note tone="warn">
                  {old ? "Saving" : "Approving"} this would result in a negative balance of <b className="num">{four(left)}</b> hours on <b>{dayMonthYear(start)}</b>.
                </Note>
              )}
            </div>
          </>
        )}
      </div>
    </Dialog>
  );
}
