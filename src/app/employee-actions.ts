"use server";

import { revalidatePath } from "next/cache";
import { orgAccess } from "@server/auth/access";
import { requireUser, getSession } from "@server/auth/dal";
import { addEmployeeToState, checkNewEmployee, setEmployeeActive } from "@server/payroll";
import { loadState, saveState } from "@server/store/payrun-store";
import type { FormState } from "@/lib/form-state";

/**
 * The business named by the form's hidden `companyId` (the Accountant Genie client id), when the signed-in
 * person may change it (server/auth/access-rules.ts). Anyone else gets null.
 */
async function editableBusiness(formData: FormData) {
  await requireUser();
  const session = await getSession();
  if (!session) return { userId: "", access: null };
  const access = await orgAccess(session, String(formData.get("companyId") ?? ""));
  return { userId: session.user.id, access: access?.canEdit ? access : null };
}

function revalidateEmployees(orgId: string) {
  revalidatePath(`/o/${orgId}`);
  revalidatePath(`/o/${orgId}/employees`);
  revalidatePath(`/o/${orgId}/pay-runs`);
  revalidatePath("/");
}

const FIELDS = ["name", "title", "type", "cls", "basis", "salary", "hourly", "hpw", "tfn", "fund", "member"] as const;

/** "Add employee" (business dashboard, Employees page): adds them to the business's saved pay run document (rules in server/payroll/roster.ts). */
export async function addEmployeeAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { userId, access } = await editableBusiness(formData);
  if (!access) return { error: "Your account can't add employees to this business." };

  const values = Object.fromEntries(FIELDS.map((f) => [f, String(formData.get(f) ?? "")]));
  const checked = checkNewEmployee(values);
  if (!checked.ok) return { fieldErrors: checked.fieldErrors, values };

  const state = await loadState(access.id);
  const e = addEmployeeToState(state, checked.input);
  await saveState(access.id, state, userId);
  revalidateEmployees(access.id);
  return {
    notice: state.run
      ? `${e.name} added and joined the current pay run. Open it to enter their hours.`
      : `${e.name} added. They'll be included when you generate the next pay run.`,
  };
}

/** Employees page "Active" switch: include or leave out an employee from new pay runs. */
export async function setEmployeeActiveAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { userId, access } = await editableBusiness(formData);
  if (!access) return { error: "Your account can't change employees for this business." };
  const id = String(formData.get("id") ?? "");
  const on = formData.get("active") === "on";
  const state = await loadState(access.id);
  const e = setEmployeeActive(state, id, on);
  if (!e) return { error: "Employee not found. Reload the page." };
  await saveState(access.id, state, userId);
  revalidateEmployees(access.id);
  return { notice: on ? `${e.name} is active again.` : `${e.name} is left out of new pay runs.` };
}
