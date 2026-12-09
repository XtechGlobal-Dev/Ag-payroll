"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { orgAccess } from "@server/auth/access";
import { requireUser, getSession } from "@server/auth/dal";
import {
  addEmployeeToState,
  addPersonToState,
  applyPayRates,
  checkInvite,
  checkNewEmployee,
  checkPayRates,
  checkPersonal,
  checkPhoto,
  logChange,
  money,
  PERSONAL_FIELDS,
  removeEmployeeFromState,
  setEmployeesActive,
  setPhotoInState,
  todayIso,
  updateEmployeeInState,
  updatePersonalInState,
} from "@server/payroll";
import { loadState, saveState } from "@server/store/payrun-store";
import type { FormState } from "@/lib/form-state";

/**
 * The business named by the form's hidden `companyId` (the Accountant Genie client id), when the signed-in
 * person may change it (server/auth/access-rules.ts). Anyone else gets null.
 */
async function editableBusiness(formData: FormData) {
  await requireUser();
  const session = await getSession();
  if (!session) return { userId: "", who: "", access: null };
  const access = await orgAccess(session, String(formData.get("companyId") ?? ""));
  // `who` is the name written beside each line of an employee's history
  return { userId: session.user.id, who: session.user.name || session.user.email, access: access?.canEdit ? access : null };
}

function revalidateEmployees(orgId: string) {
  revalidatePath(`/o/${orgId}`);
  revalidatePath(`/o/${orgId}/employees`);
  // each employee's own page
  revalidatePath("/o/[clientId]/employees/[employeeId]", "page");
  revalidatePath(`/o/${orgId}/pay-runs`);
  revalidatePath("/");
}

const FIELDS = ["name", "title", "email", "type", "cls", "basis", "salary", "hourly", "hpw", "tfn", "fund", "member"] as const;

/** "Add employee" (business dashboard, Employees page): adds them to the business's saved pay run document (rules in server/payroll/roster.ts). */
export async function addEmployeeAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { userId, who, access } = await editableBusiness(formData);
  if (!access) return { error: "Your account can't add employees to this business." };

  const values = Object.fromEntries(FIELDS.map((f) => [f, String(formData.get(f) ?? "")]));
  const checked = checkNewEmployee(values);
  if (!checked.ok) return { fieldErrors: checked.fieldErrors, values };

  const state = await loadState(access.id);
  const e = addEmployeeToState(state, checked.input);
  logChange(e, todayIso(), who, "Added to Payroll");
  await saveState(access.id, state, userId);
  revalidateEmployees(access.id);
  return {
    notice: state.run
      ? `${e.name} added and joined the current pay run. Open it to enter their hours.`
      : `${e.name} added. They'll be included when you generate the next pay run.`,
  };
}

/** Employees page "Edit details": the Add employee form's fields, saved onto the employee named by the hidden `id`. */
export async function updateEmployeeAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { userId, who, access } = await editableBusiness(formData);
  if (!access) return { error: "Your account can't change employees for this business." };

  const values = Object.fromEntries(FIELDS.map((f) => [f, String(formData.get(f) ?? "")]));
  const checked = checkNewEmployee(values);
  if (!checked.ok) return { fieldErrors: checked.fieldErrors, values };

  const state = await loadState(access.id);
  const done = updateEmployeeInState(state, String(formData.get("id") ?? ""), checked.input);
  if (!done) return { error: "Employee not found. Reload the page.", values };
  logChange(done.employee, todayIso(), who, "Employment, tax and super details updated");
  await saveState(access.id, state, userId);
  revalidateEmployees(access.id);
  const name = done.employee.name;
  return { notice: done.reopened ? `${name} saved. The open pay run is back in draft: check their pay there.` : `${name} saved.` };
}

/**
 * The employee's own page, "Personal details": their name in parts, date of birth, job title, address, contact
 * details and emergency contact, saved onto the employee named by the hidden `id` (rules in
 * server/payroll/profile.ts). None of it changes pay, so an open pay run stays as it is.
 */
export async function updatePersonalAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { userId, who, access } = await editableBusiness(formData);
  if (!access) return { error: "Your account can't change employees for this business." };

  const values = Object.fromEntries(PERSONAL_FIELDS.map((f) => [f, String(formData.get(f) ?? "")]));
  const checked = checkPersonal(values, todayIso());
  if (!checked.ok) return { error: "Nothing was saved. Fix the fields marked below.", fieldErrors: checked.fieldErrors, values };

  const state = await loadState(access.id);
  const e = updatePersonalInState(state, String(formData.get("id") ?? ""), checked.input);
  if (!e) return { error: "Employee not found. Reload the page.", values };
  logChange(e, todayIso(), who, "Personal details updated");
  await saveState(access.id, state, userId);
  revalidateEmployees(access.id);
  return { notice: `${e.name}'s personal details are saved.` };
}

/**
 * The New employee page's Save ("Add manually"): the Personal details form puts someone on file, then the person
 * lands on that employee's own page, on Employment, to set their pay, TFN and super.
 */
export async function createEmployeeAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { userId, who, access } = await editableBusiness(formData);
  if (!access) return { error: "Your account can't add employees to this business." };

  const values = Object.fromEntries(PERSONAL_FIELDS.map((f) => [f, String(formData.get(f) ?? "")]));
  const checked = checkPersonal(values, todayIso());
  if (!checked.ok) return { error: "Nothing was saved. Fix the fields marked below.", fieldErrors: checked.fieldErrors, values };

  const state = await loadState(access.id);
  const e = addPersonToState(state, checked.input);
  logChange(e, todayIso(), who, "Added to Payroll");
  await saveState(access.id, state, userId);
  revalidateEmployees(access.id);
  redirect(`/o/${access.id}/employees/${encodeURIComponent(e.id)}?tab=employment&added=1`);
}

/**
 * The employee's own page, "Upload photo": `photo` is a small data URL the browser made (192px), or "" to take
 * the photo off. It is kept on the employee in the pay run document.
 */
export async function setPhotoAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { userId, who, access } = await editableBusiness(formData);
  if (!access) return { error: "Your account can't change employees for this business." };
  const raw = String(formData.get("photo") ?? "");
  const checked = raw ? checkPhoto(raw) : ({ ok: true, photo: "" } as const);
  if (!checked.ok) return { error: checked.error };
  const state = await loadState(access.id);
  const e = setPhotoInState(state, String(formData.get("id") ?? ""), checked.photo);
  if (!e) return { error: "Employee not found. Reload the page." };
  logChange(e, todayIso(), who, checked.photo ? "Photo uploaded" : "Photo removed");
  await saveState(access.id, state, userId);
  revalidateEmployees(access.id);
  return { notice: checked.photo ? `${e.name}'s photo is saved.` : `${e.name}'s photo is removed.` };
}

/**
 * The employee's own page, "Delete": takes them off the business's file for good. Refused while they are in the
 * saved pay run (rules in server/payroll/profile.ts). The page asks first; afterwards the person lands on the list.
 */
export async function deleteEmployeeAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { userId, access } = await editableBusiness(formData);
  if (!access) return { error: "Your account can't delete employees from this business." };
  const state = await loadState(access.id);
  const done = removeEmployeeFromState(state, String(formData.get("id") ?? ""));
  if (!done.ok) return { error: done.error };
  await saveState(access.id, state, userId);
  revalidateEmployees(access.id);
  // back to the list, which says so (their own page no longer exists)
  redirect(`/o/${access.id}/employees?deleted=1`);
}

/**
 * Employees page: include or leave out employees from new pay runs. One `id` field per employee (the row's menu
 * sends one, the selection sends several); `active` is "on" to include them.
 */
export async function setEmployeeActiveAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { userId, who, access } = await editableBusiness(formData);
  if (!access) return { error: "Your account can't change employees for this business." };
  const ids = formData.getAll("id").map(String).filter(Boolean);
  const on = formData.get("active") === "on";
  const state = await loadState(access.id);
  const changed = setEmployeesActive(state, ids, on, todayIso());
  if (!changed.length) return { error: "Employee not found. Reload the page." };
  for (const e of changed) logChange(e, todayIso(), who, on ? "Included in pay runs again" : "Left out of pay runs");
  await saveState(access.id, state, userId);
  revalidateEmployees(access.id);
  const subject = changed.length === 1 ? `${changed[0].name} is` : `${changed.length} employees are`;
  return { notice: on ? `${subject} active again.` : `${subject} left out of new pay runs.` };
}

/** Employees page "Update pay rates": one `rate_<id>` field per employee listed; a blank keeps their rate. */
export async function updatePayRatesAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { userId, who, access } = await editableBusiness(formData);
  if (!access) return { error: "Your account can't change pay rates for this business." };

  const values: Record<string, string> = {};
  const typed: Record<string, string> = {};
  for (const [name, value] of formData) {
    if (!name.startsWith("rate_") || typeof value !== "string") continue;
    values[name] = value;
    typed[name.slice(5)] = value;
  }
  const state = await loadState(access.id);
  const checked = checkPayRates(state, typed);
  if (!checked.ok) return { fieldErrors: checked.fieldErrors, values };
  const changed = applyPayRates(state, checked.rates);
  if (!changed.length) return { error: "Type a new rate for at least one employee.", values };
  for (const e of changed) logChange(e, todayIso(), who, e.basis === "salary" ? `Annual salary changed to ${money(e.salary)}` : `Hourly rate changed to ${money(e.hourly)}`);
  await saveState(access.id, state, userId);
  revalidateEmployees(access.id);
  const subject = changed.length === 1 ? `${changed[0].name}'s pay rate is` : `${changed.length} pay rates are`;
  const inRun = changed.some((e) => state.run?.ids.includes(e.id));
  return { notice: inRun ? `${subject} updated. The open pay run is back in draft: check their pay there.` : `${subject} updated.` };
}

const INVITE_FIELDS = ["payee", "income", "first", "last", "email", "due", "cfirst", "clast", "cemail", "cphone"] as const;

/**
 * "Send invite" on the self-onboarding invite page (/o/[id]/employees/invite). The form is checked
 * (server/payroll/invite.ts), but nothing is sent or saved: Payroll has no self-onboarding portal and no email
 * provider yet, so the answer says so instead of pretending. What was typed comes back to the form.
 */
export async function sendInviteAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { access } = await editableBusiness(formData);
  if (!access) return { error: "Your account can't invite people to this business." };

  const values = Object.fromEntries(INVITE_FIELDS.map((f) => [f, String(formData.get(f) ?? "")]));
  const checked = checkInvite(values, todayIso());
  if (!checked.ok) return { fieldErrors: checked.fieldErrors, values };
  const { payee, first, email } = checked.input;
  const next = payee === "contractor" ? "Contractors can't be added to Payroll yet." : `For now, add ${first} yourself with Add manually.`;
  return { notice: `Self-onboarding isn't available yet, so no invite was sent to ${email}. ${next}`, values };
}
