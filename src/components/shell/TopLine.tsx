"use client";

import { issuesFor, listEmployees } from "@server/payroll";
import { usePayroll } from "@/state/PayrollProvider";
import { Topbar } from "./Topbar";
import type { MenuUser } from "./UserMenu";

/** Payroll's top bar: the bell counts employees with issues in the current run. */
export function TopLine({ user, title = "Pay runs" }: { user: MenuUser; title?: string }) {
  const { state, calc } = usePayroll();
  const count = listEmployees(state).filter((e) => issuesFor(e, calc(e.id)).length).length;
  return <Topbar title={title} user={user} alerts={count} alertsLabel="Employees need attention" />;
}
