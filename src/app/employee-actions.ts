"use server";

import { revalidatePath } from "next/cache";
import { companyAccess } from "@server/auth/access";
import { requireUser } from "@server/auth/dal";
import { addEmployeeToState, checkNewEmployee, setEmployeeActive } from "@server/payroll";
import { loadState, saveState } from "@server/store/payrun-store";
import type { FormState } from "@/lib/form-state";

/**
 * The company named by the form's hidden `companyId`, when the signed-in user may change it: a company user
 * for their own company, a CA for a company they added (server/auth/access.ts). Anyone else gets null.
 */
async function editableCompany(formData: FormData) {
  const user = await requireUser(["company", "ca"]);
  const access = await companyAccess(user, String(formData.get("companyId") ?? ""));
  return { user, access: access?.canEdit ? access : null };
}

function revalidateEmployees(companyId: string) {
  revalidatePath("/");
  revalidatePath("/employees");
  revalidatePath("/payroll");
  revalidatePath(`/ca/companies/${companyId}/employees`);
  revalidatePath(`/ca/companies/${companyId}/payroll`);
}

const FIELDS = ["name", "title", "type", "cls", "basis", "salary", "hourly", "hpw", "tfn", "fund", "member"] as const;

/** "Add employee" (company dashboard, Employees page, CA client Employees page): adds them to the company's saved pay run document (rules in server/payroll/roster.ts). */
export async function addEmployeeAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { user, access } = await editableCompany(formData);
  if (!access) return { error: "Your account can't add employees to this company." };

  const values = Object.fromEntries(FIELDS.map((f) => [f, String(formData.get(f) ?? "")]));
  const checked = checkNewEmployee(values);
  if (!checked.ok) return { fieldErrors: checked.fieldErrors, values };

  const state = await loadState(access.companyId);
  const e = addEmployeeToState(state, checked.input);
  await saveState(access.companyId, state, user.id);
  revalidateEmployees(access.companyId);
  return {
    notice: state.run
      ? `${e.name} added and joined the current pay run. Open it to enter their hours.`
      : `${e.name} added. They'll be included when you generate the next pay run.`,
  };
}

/** Employees page "Active" switch: include or leave out an employee from new pay runs. */
export async function setEmployeeActiveAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { user, access } = await editableCompany(formData);
  if (!access) return { error: "Your account can't change employees for this company." };
  const id = String(formData.get("id") ?? "");
  const on = formData.get("active") === "on";
  const state = await loadState(access.companyId);
  const e = setEmployeeActive(state, id, on);
  if (!e) return { error: "Employee not found. Reload the page." };
  await saveState(access.companyId, state, user.id);
  revalidateEmployees(access.companyId);
  return { notice: on ? `${e.name} is active again.` : `${e.name} is left out of new pay runs.` };
}
