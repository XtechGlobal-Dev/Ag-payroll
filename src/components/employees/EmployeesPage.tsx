"use client";

import Link from "next/link";
import { useActionState, useOptimistic, useState } from "react";
import { EMPLOYMENT_TYPE_NAME, money, type Roster, type RosterEntry } from "@server/payroll";
import { setEmployeeActiveAction } from "@/app/employee-actions";
import { FormMessage } from "@/components/ui/fields";
import { CardHead } from "@/components/dashboard/parts";
import { AddEmployeeDialog, useAddEmployeeForm } from "@/components/employees/AddEmployeeDialog";
import { Avatar } from "@/components/ui/badges";
import { PeopleIcon } from "@/components/ui/icons";
import { EMPTY_FORM } from "@/lib/form-state";

type Filter = "all" | "active" | "inactive";

/** Shown when a CA opens a client's employees: which company, a way back, and its pay runs. */
export interface EmployeesContext {
  companyName: string;
  note: string;
  backHref: string;
  backLabel: string;
}

const TFN_PILL: Record<RosterEntry["tfn"], React.ReactNode> = {
  ok: <span className="spill ok"><i>✓</i>Valid</span>,
  none: <span className="spill warn"><i>!</i>Not provided</span>,
  bad: <span className="spill bad"><i>!</i>Check</span>,
};

/**
 * Employees on file for one business (/o/[id]/employees): add employees and choose who is included in new
 * pay runs. `companyId` is the business (Accountant Genie client id). View-only people see the list only.
 */
export function EmployeesPage({
  companyId,
  roster,
  hasRun,
  payrollHref,
  canEdit = true,
  context,
}: {
  companyId: string;
  roster: Roster;
  hasRun: boolean;
  /** This business's pay run screen. */
  payrollHref: string;
  canEdit?: boolean;
  context?: EmployeesContext;
}) {
  const add = useAddEmployeeForm();
  const [toggleState, toggle] = useActionState(setEmployeeActiveAction, EMPTY_FORM);
  // The switch moves at once; the saved value comes back from the server when the page refreshes.
  const [activeById, setActive] = useOptimistic(
    Object.fromEntries(roster.all.map((e) => [e.id, e.active])) as Record<string, boolean>,
    (cur, next: { id: string; on: boolean }) => ({ ...cur, [next.id]: next.on }),
  );
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");

  const activeCount = Object.values(activeById).filter(Boolean).length;
  const needle = q.trim().toLowerCase();
  const rows = roster.all.filter((e) => {
    if (filter === "active" && !activeById[e.id]) return false;
    if (filter === "inactive" && activeById[e.id]) return false;
    return !needle || `${e.name} ${e.title} ${e.cls} ${e.id}`.toLowerCase().includes(needle);
  });
  const notice = add.state.notice && !add.open ? add.state : toggleState;

  return (
    <div className="emp-page">
      {context && (
        <section className="dcard emp-ctx">
          <Link href={context.backHref} className="ctxbar-back">
            ← {context.backLabel}
          </Link>
          <span className="ctxbar-who">
            <b>{context.companyName}</b>
            <small>{context.note}</small>
          </span>
          <span className="grow" />
          <Link href={payrollHref} className="btn btn-sm">
            Run payroll →
          </Link>
        </section>
      )}
      <section className="dcard">
        <CardHead
          title="Employees"
          icon={<PeopleIcon />}
          extra={
            <>
              <span className="badge badge-blue num">{activeCount} active</span>
              {roster.all.length > activeCount && <span className="badge badge-grey num">{roster.all.length - activeCount} inactive</span>}
              {canEdit && (
                <button type="button" className="btn btn-primary btn-sm" onClick={() => add.setOpen(true)}>
                  + Add employee
                </button>
              )}
            </>
          }
        />
        <p className="dcard-text">
          Active employees are included when you generate a pay run. Switching someone off leaves them out of new pay runs
          {hasRun ? (
            <>
              ; the <Link href={payrollHref}>pay run already open</Link> keeps its employees.
            </>
          ) : (
            "."
          )}
        </p>
        <FormMessage state={notice} />

        <div className="emp-tools">
          <div className="emp-filter" role="group" aria-label="Show">
            {(["all", "active", "inactive"] as const).map((f) => (
              <button key={f} type="button" className={`emp-chip${filter === f ? " on" : ""}`} aria-pressed={filter === f} onClick={() => setFilter(f)}>
                {f === "all" ? "All" : f === "active" ? "Active" : "Inactive"}
              </button>
            ))}
          </div>
          <input className="input emp-search" type="search" placeholder="Search name, title or ID" aria-label="Search employees" value={q} onChange={(ev) => setQ(ev.target.value)} />
        </div>

        <div className="table-wrap">
          <table className="table dtable">
            <thead>
              <tr>
                <th>Employee</th>
                <th>Type &amp; classification</th>
                <th className="r">Base rate</th>
                <th className="r">Hours / week</th>
                <th>TFN</th>
                <th>Super fund</th>
                {hasRun && <th>Current run</th>}
                <th>Active</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((e) => {
                const on = activeById[e.id];
                return (
                  <tr key={e.id} className={on ? undefined : "emp-off"}>
                    <td>
                      <div className="name-cell">
                        <Avatar name={e.name} size={36} />
                        <div>
                          <b>{e.name}</b>
                          <small>
                            {e.id}
                            {e.title ? ` · ${e.title}` : ""}
                          </small>
                        </div>
                      </div>
                    </td>
                    <td>
                      <b>{e.typeLabel}</b>
                      <small>{e.cls}</small>
                    </td>
                    <td className="r num">
                      <b>{money(e.base)}/h</b>
                      <small>{e.salary ? `${money(e.salary, 0)} a year` : e.typeLabel === EMPLOYMENT_TYPE_NAME.cas ? "before casual loading" : "hourly"}</small>
                    </td>
                    <td className="r num">{e.hpw ? e.hpw : <span className="muted">Casual</span>}</td>
                    <td>{TFN_PILL[e.tfn]}</td>
                    <td>{e.fund || <span className="muted">Not set</span>}</td>
                    {hasRun && <td>{e.inRun ? <span className="badge badge-green">In this run</span> : <span className="badge badge-grey">Not in run</span>}</td>}
                    <td>
                      <form
                        action={(fd) => {
                          setActive({ id: e.id, on: !on });
                          toggle(fd);
                        }}
                      >
                        <input type="hidden" name="companyId" value={companyId} />
                        <input type="hidden" name="id" value={e.id} />
                        {!on && <input type="hidden" name="active" value="on" />}
                        <button type="submit" className="switch" role="switch" aria-checked={on} aria-label={`${e.name} active`} disabled={!canEdit}>
                          <span className="tr" />
                          {on ? "Active" : "Off"}
                        </button>
                      </form>
                    </td>
                  </tr>
                );
              })}
              {!rows.length && (
                <tr>
                  <td colSpan={hasRun ? 8 : 7} className="muted">
                    {roster.all.length ? "No employees match." : "No employees yet. Add your first one to start a pay run."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
      {add.open && <AddEmployeeDialog companyId={companyId} state={add.state} action={add.action} hasRun={hasRun} onClose={() => add.setOpen(false)} />}
    </div>
  );
}
