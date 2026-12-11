"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { hours as showHours, leaveDatesText, leaveLabel, leaveStage, paidHours, type LeavePerson, type LeaveRequest, type LeaveStage } from "@server/payroll";
import { Ask, Empty, Problem, useOp } from "@/components/employees/tabs/kit";
import { useMenu } from "@/components/employees/NewEmployeeButton";
import { CHEVRON, Svg } from "@/components/employees/PersonalFields";
import { DatePicker } from "@/components/ui/DatePicker";
import { Duo } from "@/components/ui/duo-icons";
import { Pager } from "@/components/ui/Pager";
import { employeeTabAction, approveAllLeaveAction } from "@/app/employee-actions";
import { cutPage, PAGE_SIZES, type PageSize } from "@/lib/paging";
import { useToast } from "@/lib/use-toast";
import type { FormState } from "@/lib/form-state";
import { canChange, leaveName, LeaveRow, PayLate, RequestDialog, totalHours, ViewRequest, type LeaveOp } from "./leave-kit";

type Tab = "current" | "history";
type Sort = "soon" | "late" | "surname" | "status";
interface Row {
  r: LeaveRequest;
  person: LeavePerson;
  stage: LeaveStage;
}

const WORD: Record<LeaveStage, string> = { review: "To review", upcoming: "Upcoming", unpaid: "Not yet paid", taken: "Taken", rejected: "Rejected" };
const CURRENT: readonly LeaveStage[] = ["review", "upcoming", "unpaid"];
const HISTORY: readonly LeaveStage[] = ["taken", "rejected"];
const byName = new Intl.Collator("en", { sensitivity: "base", numeric: true });

/** The closed info card is remembered in this browser. */
const TIP_KEY = "agp-leave-tip";
const noWatch = () => () => {};
const tipShut = () => localStorage.getItem(TIP_KEY) === "1";

/**
 * Leave for the whole business (/o/[id]/leave; user request 2026-12-11, "as Xero's"): Current (To review with
 * Approve all, Upcoming, Not yet paid) and History (taken and rejected), a search, filters and a sort. New request
 * asks whose leave it is, then is the same pop-up as on an employee's Leave tab. View-only people see it all with
 * nothing to press but View.
 */
export function LeavePage({ companyId, people, today, canEdit, run, approveAll }: {
  companyId: string;
  people: readonly LeavePerson[];
  today: string;
  canEdit: boolean;
  /** The actions (props so a preview page can pass its own without the sign-in). */
  run?: LeaveOp;
  approveAll?: () => Promise<FormState>;
}) {
  const [tab, setTab] = useState<Tab>("current");
  const [q, setQ] = useState("");
  const [type, setType] = useState("");
  const [stage, setStage] = useState<LeaveStage | "">("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [sort, setSort] = useState<Sort | "">("");
  const [page, setPage] = useState(1);
  const [per, setPer] = useState<PageSize>(PAGE_SIZES[0]);
  const [request, setRequest] = useState<{ kind: "leave" | "cash"; row?: Row } | null>(null);
  const [viewing, setViewing] = useState<Row | null>(null);
  const [rejecting, setRejecting] = useState<Row | null>(null);
  const [paying, setPaying] = useState<Row | null>(null);
  const [tipGone, setTipGone] = useState(false);
  const shut = useSyncExternalStore(noWatch, tipShut, () => true);
  const add = useMenu();
  const search = useRef<HTMLInputElement>(null);
  const { say, node: toast } = useToast();
  const send: LeaveOp = run ?? ((id, op, data) => employeeTabAction(companyId, id, op, data));
  const op = useOp((name, data) => {
    const { emp, ...rest } = data as { emp: string };
    return name === "all" ? (approveAll ?? (() => approveAllLeaveAction(companyId)))() : send(emp, name, rest);
  }, say);

  // "/" jumps to the search, as on the Employees page
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey || (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)))) return;
      e.preventDefault();
      search.current?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const all = people.flatMap((person) => person.leave.requests.map((r): Row => ({ r, person, stage: leaveStage(r, today, person.slips) })));
  const stages = tab === "current" ? CURRENT : HISTORY;
  const mine = all.filter((x) => stages.includes(x.stage));
  const kinds = [...new Set(all.map((x) => x.r.key))];
  const nameOf = (k: string) => leaveLabel(all.find((x) => x.r.key === k)!.r);
  const needle = q.trim().toLowerCase();
  const filtered = mine.filter(
    ({ r, person, stage: s }) =>
      (!stage || s === stage) &&
      (!type || r.key === type) &&
      (!from || r.end >= from) &&
      (!to || r.start <= to) &&
      (!needle || `${person.name} ${leaveName(r)} ${r.kind === "cash" ? "cash out" : ""} ${r.desc} ${leaveDatesText(r.start, r.end)}`.toLowerCase().includes(needle)),
  );
  const order = sort || (tab === "current" ? "soon" : "late");
  const sorted = [...filtered].sort((a, b) => (order === "status" ? stages.indexOf(a.stage) - stages.indexOf(b.stage) : order === "surname" ? byName.compare(a.person.last || a.person.first, b.person.last || b.person.first) || byName.compare(a.person.first, b.person.first) : 0) || (order === "late" ? -1 : 1) * a.r.start.localeCompare(b.r.start));
  const narrowed = !!(needle || type || stage || from || to);
  const groups = CURRENT.map((s) => [s, sorted.filter((x) => x.stage === s)] as const).filter(([, list]) => list.length);
  const cut = cutPage(sorted.length, page, per);
  const clear = () => (setQ(""), setType(""), setStage(""), setFrom(""), setTo(""), setPage(1));
  const open = (t: Tab) => (setTab(t), setStage(""), setPage(1));
  const row = (x: Row, pill: boolean) => (
    <LeaveRow
      key={`${x.person.id}-${x.r.id}`}
      r={x.r}
      stage={x.stage}
      stageLabel={pill ? WORD[x.stage] : undefined}
      today={today}
      person={x.person}
      paid={paidHours(x.r, x.person.slips)}
      canEdit={canEdit}
      busy={op.busy}
      onOpen={() => (canEdit && canChange(x.r, x.person) ? setRequest({ kind: x.r.kind, row: x }) : setViewing(x))}
      onApprove={() => op.send("leave-approve", { emp: x.person.id, id: x.r.id })}
      onReject={() => setRejecting(x)}
      inRun={x.person.leave.inRun[x.r.id] ?? 0}
      due={x.person.leave.due}
      onLate={(on) => (on ? setPaying(x) : op.send("leave-late", { emp: x.person.id, id: x.r.id, on }))}
    />
  );

  return (
    <div className="emps lt">
      <section className="emp-panel" aria-labelledby="lt-title" aria-busy={op.busy}>
        <div className="emp-bar">
          <h2 id="lt-title">Leave</h2>
          <div className="seg" role="group" aria-label="Leave">
            {([["current", "Current"], ["history", "History"]] as const).map(([k, label]) => (
              <button key={k} type="button" aria-pressed={tab === k} onClick={() => open(k)}>
                {label}
              </button>
            ))}
          </div>
          <div className="dir-search emp-find">
            <Duo name="search" size={18} line />
            <input ref={search} type="search" value={q} onChange={(e) => (setQ(e.target.value), setPage(1))} aria-label="Search leave" placeholder="Search by employee, leave type or note" />
          </div>
          {canEdit && (
            <div className="et-menu" ref={add.wrap}>
              <button ref={add.button} type="button" className="bbtn primary lt-new" aria-haspopup="menu" aria-expanded={add.open} onClick={() => add.setOpen(!add.open)}>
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

        {!shut && !tipGone && (
          <div className="lt-tip">
            <span className="lt-tip-ic" aria-hidden="true">
              <Duo name="sun" size={20} />
            </span>
            <p>
              <b>Employee leave</b>
              Review and approve requests, schedule leave, and see who&apos;s away. Approved leave goes into the pay run for its dates by itself.
            </p>
            <button type="button" className="et-x" aria-label="Close" onClick={() => (localStorage.setItem(TIP_KEY, "1"), setTipGone(true))}>
              <Duo name="x" size={17} stroke={2} />
            </button>
          </div>
        )}

        {mine.length > 0 && (
          <div className="lt-tools">
            <div className="lv-chips" role="group" aria-label="Status">
              {(["", ...stages] as const).map((s) => (
                <button key={s} type="button" aria-pressed={stage === s} onClick={() => (setStage(s), setPage(1))}>
                  {s ? WORD[s] : "All"}
                  <span className="num">{s ? mine.filter((x) => x.stage === s).length : mine.length}</span>
                </button>
              ))}
            </div>
            <div className="lt-filters">
              <select className="inv-input inv-select" aria-label="Leave type" value={type} onChange={(e) => (setType(e.target.value), setPage(1))}>
                <option value="">All leave types</option>
                {kinds.map((k) => (
                  <option key={k} value={k}>
                    {nameOf(k)}
                  </option>
                ))}
              </select>
              <span className="lt-range">
                <DatePicker value={from} onChange={(d) => (setFrom(d), setPage(1))} today={today} max={to || undefined} label="From" placeholder="From" />
                <span aria-hidden="true">–</span>
                <DatePicker value={to} onChange={(d) => (setTo(d), setPage(1))} today={today} min={from || undefined} label="To" placeholder="To" />
              </span>
              <select className="inv-input inv-select" aria-label="Sort by" value={order} onChange={(e) => setSort(e.target.value as Sort)}>
                <option value="soon">Earliest first</option>
                <option value="late">Latest first</option>
                <option value="surname">Surname A–Z</option>
                <option value="status">Status</option>
              </select>
              {narrowed && (
                <button type="button" className="lt-clear" onClick={clear}>
                  Clear
                </button>
              )}
            </div>
          </div>
        )}

        <div className={`lt-body${sorted.length ? "" : " none"}`}>
          {!rejecting && !paying && <Problem error={op.error} />}
          {!sorted.length ? (
            narrowed ? (
              <Empty title="Nothing matches" text="Change the search or the filters." />
            ) : tab === "history" ? (
              <Empty icon={<Duo name="history" size={26} />} title="No leave history yet" text="Leave that has been paid, and requests you reject, are listed here." />
            ) : people.length ? (
              <Empty icon={<Duo name="sun" size={26} />} title="No leave coming up" text={canEdit ? "Requests to review and approved leave are listed here." : "Approved leave is listed here."}>
                {canEdit && (
                  <button type="button" className="bbtn primary" onClick={() => setRequest({ kind: "leave" })}>
                    New request
                  </button>
                )}
              </Empty>
            ) : (
              <Empty icon={<Duo name="users" size={26} />} title="No employees yet" text="Leave is kept for each employee.">
                <Link className="bbtn" href={`/o/${companyId}/employees`}>
                  Go to Employees
                </Link>
              </Empty>
            )
          ) : tab === "current" ? (
            groups.map(([s, list]) => (
              <section key={s} className="lv-group">
                <h4>
                  {WORD[s]}
                  <small>
                    {list.length === 1 ? "1 request" : `${list.length} requests`}, {showHours(totalHours(list.map((x) => x.r)))} hours
                  </small>
                  {s === "review" && canEdit && list.length > 1 && !narrowed && (
                    <button type="button" className="lv-all" disabled={op.busy} onClick={() => op.send("all", { emp: "" })}>
                      Approve all
                    </button>
                  )}
                </h4>
                {s === "unpaid" && <p className="lv-why">These dates are over and no confirmed pay run has paid them yet.</p>}
                <ul>{list.map((x) => row(x, false))}</ul>
              </section>
            ))
          ) : (
            <section className="lv-group">
              <ul>{sorted.slice(cut.from, cut.to).map((x) => row(x, true))}</ul>
            </section>
          )}
        </div>
        {tab === "history" && sorted.length > 0 ? (
          <Pager total={sorted.length} cut={cut} per={per} nouns={["request", "requests"]} onPage={setPage} onPer={(n) => (setPer(n), setPage(1))} />
        ) : (
          <p className="emp-foot">
            Showing {sorted.length === 1 ? "1 request" : `${sorted.length} requests`}.
          </p>
        )}
      </section>

      {request && (
        <RequestDialog
          kind={request.kind}
          old={request.row?.r}
          person={request.row?.person}
          people={people}
          run={send}
          say={say}
          today={today}
          onReject={request.row ? () => (setRequest(null), setRejecting(request.row!)) : undefined}
          onClose={() => setRequest(null)}
        />
      )}
      {viewing && <ViewRequest r={viewing.r} stage={viewing.stage} person={viewing.person} onClose={() => setViewing(null)} />}
      {rejecting && (
        <Ask
          title="Reject this leave?"
          text={`${rejecting.person.name}: ${leaveName(rejecting.r)}, ${leaveDatesText(rejecting.r.start, rejecting.r.end)}.${rejecting.r.status === "approved" ? ` The ${showHours(rejecting.r.total)} hours go back to their balance.` : ""}`}
          yes={op.busy ? "Rejecting…" : "Reject"}
          busy={op.busy}
          error={op.error}
          onYes={() => op.send("leave-reject", { emp: rejecting.person.id, id: rejecting.r.id }, () => setRejecting(null))}
          onClose={() => (op.clear(), setRejecting(null))}
        />
      )}
      {paying && <PayLate who={paying.person.name} r={paying.r} busy={op.busy} error={op.error} onYes={() => op.send("leave-late", { emp: paying.person.id, id: paying.r.id, on: true }, () => setPaying(null))} onClose={() => (op.clear(), setPaying(null))} />}
      {toast}
    </div>
  );
}
