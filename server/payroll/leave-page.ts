/** The business's Leave page (2026-12-11, as Xero's): everyone's leave in one place. Pure. */
import { employeeTabsOf, type EmployeeTabs } from "./employee-tabs";
import type { LeaveSlip } from "./leave-book";
import { nameParts } from "./roster";
import type { AppState, Employee } from "./types";

/** One employee as their leave needs them: no pay rate, TFN or payslip figures. */
export interface LeavePerson extends Pick<EmployeeTabs, "leave" | "schedule" | "holidayDates"> {
  id: string;
  name: string;
  first: string;
  last: string;
  photo: string;
  /** In new pay runs: people left out can't be given new leave from the page. */
  active: boolean;
  pay: Pick<EmployeeTabs["pay"], "type" | "hpw">;
  slips: LeaveSlip[];
}

export function leavePersonOf(state: AppState, e: Employee): LeavePerson {
  const t = employeeTabsOf(state, e);
  const n = nameParts(e);
  return {
    id: e.id,
    name: e.name || "Unnamed employee",
    first: [n.first, n.middle].filter(Boolean).join(" "),
    last: n.last,
    photo: typeof e.photo === "string" ? e.photo : "",
    active: e.inc !== false,
    leave: t.leave,
    schedule: t.schedule,
    holidayDates: t.holidayDates,
    pay: { type: t.pay.type, hpw: t.pay.hpw },
    slips: t.slips.map(({ start, end, leave, took, accrued }) => ({ start, end, leave, took, accrued })),
  };
}

export const leavePeopleOf = (state: AppState): LeavePerson[] => state.emps.map((e) => leavePersonOf(state, e));
