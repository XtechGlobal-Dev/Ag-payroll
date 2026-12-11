import Link from "next/link";
import type { Setup, SetupKey } from "@server/payroll";

const WHERE: Record<SetupKey, string> = { org: "settings?tab=org", accounts: "settings?tab=org", freq: "settings?tab=freq", employees: "employees", stp: "stp?tab=setup" };
const TODO: Record<SetupKey, string> = { org: "Add details", accounts: "Add accounts", freq: "Add a pay frequency", employees: "Add employees", stp: "Set up" };

/** Get started (/o/[id]/setup; 2026-12-11, laid out as the checklist on Xero's Payroll overview). */
export function SetupPage({ companyId, setup, canEdit }: { companyId: string; setup: Setup; canEdit: boolean }) {
  const base = `/o/${companyId}`;
  // the first step left is the one to press
  const next = setup.steps.find((s) => !s.done)?.key;
  return (
    <div className="emps lt">
      <section className="emp-panel" aria-labelledby="gs-title">
        <div className="gs">
          <h2 id="gs-title">{setup.ready ? "Payroll is set up" : "Let's set up payroll"}</h2>
          <p>{setup.ready ? "Everything is in place to pay your employees." : setup.started ? "A few things are still missing." : "There are just a few tasks to complete before your first pay run."}</p>
          <div className="gs-bar" role="progressbar" aria-valuemin={0} aria-valuemax={setup.steps.length} aria-valuenow={setup.done} aria-label="Steps completed">
            <i style={{ width: `${(setup.done / setup.steps.length) * 100}%` }} />
          </div>
          <small>
            {setup.done} of {setup.steps.length} completed
          </small>
          <ol>
            {setup.steps.map((s) => (
              <li key={s.key} className={s.done ? "done" : undefined}>
                <span className="gs-mark" aria-hidden="true">
                  {s.done && (
                    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                      <path d="m3 8.5 3.2 3.2L13 5" />
                    </svg>
                  )}
                </span>
                <span className="ps-t">
                  <b>{s.title}</b>
                  <small>{s.about}</small>
                  {s.note && <small className="gs-note">{s.note}</small>}
                </span>
                {s.done && <span className="emp-pill lv-pill ok">Completed</span>}
                {(canEdit || s.done) && (
                  <Link href={`${base}/${WHERE[s.key]}`} className={`bbtn${s.key === next ? " primary" : ""}`} aria-label={`${canEdit ? (s.done ? "Edit" : TODO[s.key]) : "View"}: ${s.title}`}>
                    {canEdit ? (s.done ? "Edit" : TODO[s.key]) : "View"}
                  </Link>
                )}
              </li>
            ))}
          </ol>
          {canEdit && setup.ready && !setup.started && (
            <Link href={`${base}/pay-runs?new=1`} className="bbtn primary gs-go">
              Start your first pay run
            </Link>
          )}
        </div>
      </section>
    </div>
  );
}

/** "Need to finish setting up payroll?", above a page while a step is left. */
export function SetupNote({ companyId, setup }: { companyId: string; setup: Setup }) {
  if (setup.ready) return null;
  return (
    <div className="gs-banner">
      <span>
        <b>Finish setting up payroll</b>
        <small>
          {setup.done} of {setup.steps.length} steps are completed.
        </small>
      </span>
      <Link href={`/o/${companyId}/setup`} className="bbtn primary">
        Continue setup
      </Link>
    </div>
  );
}
