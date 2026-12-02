"use client";

import Link from "next/link";
import { useState } from "react";
import { money, type Roster, type RosterEntry } from "@server/payroll";
import { CardHead } from "@/components/dashboard/parts";
import { AddEmployeeDialog, useAddEmployeeForm } from "@/components/employees/AddEmployeeDialog";
import { Avatar } from "@/components/ui/badges";
import { PeopleIcon } from "@/components/ui/icons";

const SHOW = 6;

const TFN_NOTE: Record<RosterEntry["tfn"], string | null> = { ok: null, none: "No TFN yet", bad: "TFN to check" };

/** Business dashboard panel: employees included in new pay runs, with "+ Add employee". `companyId` is the business (Accountant Genie client) id. */
export function ActiveEmployees({ companyId, employeesHref, canEdit, roster, hasRun }: { companyId: string; employeesHref: string; canEdit: boolean; roster: Roster; hasRun: boolean }) {
  const { open, setOpen, state, action } = useAddEmployeeForm();
  const [showAll, setShowAll] = useState(false);

  const { active, inactive } = roster;
  const list = showAll ? active : active.slice(0, SHOW);

  return (
    <section className="dcard">
      <CardHead title="Active employees" icon={<PeopleIcon />} href={employeesHref} extra={<span className="badge badge-blue num">{active.length}</span>} />
      {state.notice && !open && (
        <p className="auth-msg ok emp-notice" role="status">
          {state.notice}
        </p>
      )}
      <ul className="dlist">
        {list.map((e) => (
          <li key={e.id}>
            <Avatar name={e.name} size={36} />
            <span className="dlist-main">
              <b>{e.name}</b>
              <small>
                {e.typeLabel} · {e.title || e.cls}
              </small>
            </span>
            <span className="dlist-val">
              <b className="num">{money(e.base)}/h</b>
              {TFN_NOTE[e.tfn] ? (
                <small className="emp-flag">{TFN_NOTE[e.tfn]}</small>
              ) : (
                hasRun && <small>{e.inRun ? "In this run" : "Not in this run"}</small>
              )}
            </span>
          </li>
        ))}
        {!active.length && <li className="muted small">No active employees. Add your first one to start a pay run.</li>}
      </ul>
      {active.length > SHOW && (
        <button type="button" className="btn-link emp-more" onClick={() => setShowAll((v) => !v)} aria-expanded={showAll}>
          {showAll ? "Show fewer" : `Show all ${active.length}`}
        </button>
      )}
      {inactive > 0 && (
        <p className="muted small emp-inactive">
          {inactive} more on file, left out of new pay runs. <Link href={employeesHref}>Manage employees</Link>
        </p>
      )}
      {canEdit && (
        <button type="button" className="btn-soft emp-add" onClick={() => setOpen(true)}>
          + Add employee
        </button>
      )}
      {open && <AddEmployeeDialog companyId={companyId} state={state} action={action} hasRun={hasRun} onClose={() => setOpen(false)} />}
    </section>
  );
}
