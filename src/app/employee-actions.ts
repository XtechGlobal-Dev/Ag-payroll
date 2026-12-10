"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { orgAccess } from "@server/auth/access";
import { requireUser, getSession } from "@server/auth/dal";
import { inviteEmail } from "@server/mail/invite-email";
import { deliver } from "@server/mail/mail";
import { inviteLink, newInviteKey } from "@server/onboard/link";
import {
  addEmployeeToState,
  addInviteToState,
  addPersonToState,
  applyPayRates,
  applyStpDetails,
  approveInvite,
  checkBank,
  checkImportRows,
  checkInvite,
  checkNewEmployee,
  checkPayRates,
  checkPersonal,
  checkPhoto,
  checkStpDetails,
  findInvite,
  IMPORT_MAX_ROWS,
  importPeopleToState,
  logChange,
  markInviteEmailed,
  money,
  onFileKeys,
  PERSONAL_FIELDS,
  rejectInvite,
  removeEmployeeFromState,
  removeInviteFromState,
  setBankInState,
  setEmployeesActive,
  setInviteKey,
  setPhotoInState,
  STP_FIELDS,
  switchInviteToManual,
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
  // each invite's review page
  revalidatePath("/o/[clientId]/employees/onboarding/[inviteId]", "page");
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
 * "Save & continue" on the Update page (/o/[id]/employees/[employeeId]/update, user request 2026-12-10, from Xero's
 * "Update employee details for Single Touch Payroll Phase 2"): the income type and the TFN or TFN exemption, saved
 * onto the employee named by the hidden `id` (rules in server/payroll/stp-details.ts). Then the person lands on
 * the employee's own page, on Employment, which says what their file still needs (`?updated=1`; `run=1` when a
 * new TFN put an open pay run back to draft).
 */
export async function updateStpAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { userId, who, access } = await editableBusiness(formData);
  if (!access) return { error: "Your account can't change employees for this business." };

  const values = Object.fromEntries(STP_FIELDS.map((f) => [f, String(formData.get(f) ?? "")]));
  // the TFN is never sent back to the page, even when it was refused
  const back = { ...values, tfn: "" };
  const state = await loadState(access.id);
  const id = String(formData.get("id") ?? "");
  const e = state.emps.find((x) => x.id === id);
  if (!e) return { error: "Employee not found. Go back to the list.", values: back };
  const checked = checkStpDetails(values, e);
  if (!checked.ok) return { error: "Nothing was saved. Fix the fields marked below.", fieldErrors: checked.fieldErrors, values: back };
  const done = applyStpDetails(state, id, checked.input);
  if (!done) return { error: "Employee not found. Go back to the list.", values: back };
  logChange(done.employee, todayIso(), who, "Employment and tax details updated (employment type, income type, TFN)");
  await saveState(access.id, state, userId);
  revalidateEmployees(access.id);
  redirect(`/o/${access.id}/employees/${encodeURIComponent(id)}?tab=employment&updated=1${done.reopened ? "&run=1" : ""}`);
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
 * Bulk import's "Create N employees" (`/o/[clientId]/employees/import`): `rows` is the Review step's table as
 * JSON, one object of field values per employee. Every row is checked again here, against who is on file now; one
 * wrong row refuses the whole import, with what is wrong in each cell, so nobody is left half imported. Each
 * person lands as "Add manually" leaves one (no pay rate, TFN or super fund), with their start date and
 * classification. Rules in server/payroll/import.ts.
 */
export async function importEmployeesAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { userId, who, access } = await editableBusiness(formData);
  if (!access) return { error: "Your account can't add employees to this business." };

  let sent: unknown = null;
  try {
    sent = JSON.parse(String(formData.get("rows") ?? ""));
  } catch {
    // not JSON: treated as nothing sent
  }
  if (!Array.isArray(sent) || !sent.length) return { error: "There are no employees to import. Upload your file again." };
  if (sent.length > IMPORT_MAX_ROWS) return { error: `Import up to ${IMPORT_MAX_ROWS} employees at a time.` };
  const rows = sent.map((r): Record<string, unknown> => (r && typeof r === "object" && !Array.isArray(r) ? (r as Record<string, unknown>) : {}));

  const today = todayIso();
  const state = await loadState(access.id);
  const checked = checkImportRows(rows, today, onFileKeys(state));
  if (!checked.ok) return { error: "Nothing was imported. Fix the cells marked in red, then create the employees again.", rowErrors: checked.errors };

  const added = importPeopleToState(state, checked.people, { today, who });
  await saveState(access.id, state, userId);
  revalidateEmployees(access.id);
  return { imported: added.length, people: added.slice(0, 8).map((e) => ({ id: e.id, name: e.name })) };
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
  if (!Object.keys(checked.rates).length) return { error: "Type a new rate for at least one employee.", values };
  const changed = applyPayRates(state, checked.rates);
  // every rate confirmed is the one already on file ("No change" on the Review step): nothing to save or to log
  if (!changed.length) return { notice: "No pay rates changed." };
  for (const e of changed) logChange(e, todayIso(), who, e.basis === "salary" ? `Annual salary changed to ${money(e.salary)}` : `Hourly rate changed to ${money(e.hourly)}`);
  await saveState(access.id, state, userId);
  revalidateEmployees(access.id);
  const subject = changed.length === 1 ? `${changed[0].name}'s pay rate is` : `${changed.length} pay rates are`;
  const inRun = changed.some((e) => state.run?.ids.includes(e.id));
  return { notice: inRun ? `${subject} updated. The open pay run is back in draft: check their pay there.` : `${subject} updated.` };
}

const INVITE_FIELDS = ["payee", "income", "first", "last", "email", "due", "cfirst", "clast", "cemail", "cphone"] as const;

/**
 * "Send invite" on the self-onboarding invite page (/o/[id]/employees/invite). The form is checked and the invite
 * is kept on the business's document (server/payroll/invite.ts), with a new secret link to the invited person's
 * own page (server/onboard/link.ts). The answer carries that link, once: Payroll has no email provider yet, so
 * the firm sends it itself, and the page says so. A contractor's invite is not kept, because contractors can't be
 * added to Payroll; the form says so and keeps what was typed.
 */
export async function sendInviteAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { userId, who, access } = await editableBusiness(formData);
  if (!access) return { error: "Your account can't invite people to this business." };

  const values = Object.fromEntries(INVITE_FIELDS.map((f) => [f, String(formData.get(f) ?? "")]));
  const today = todayIso();
  const checked = checkInvite(values, today);
  if (!checked.ok) return { fieldErrors: checked.fieldErrors, values };
  if (checked.input.payee === "contractor") return { notice: "Contractors can't be added to Payroll yet, so this invite was not saved or sent.", values };

  const state = await loadState(access.id);
  const { key, keyHash } = newInviteKey();
  const added = addInviteToState(state, checked.input, { id: randomUUID(), today, who, business: access.name, keyHash });
  if (!added.ok) return { fieldErrors: added.fieldErrors, values };
  // saved before the email goes, so the link already works when it arrives
  await saveState(access.id, state, userId);
  const { id, first, last, email } = added.invite;
  const url = inviteLink(access.id, id, key);
  const mail = await emailInvite(access.id, state, added.invite, url, userId);
  revalidateEmployees(access.id);
  return { notice: `${first} ${last}`.trim(), link: { url, email, name: first }, mail };
}

/**
 * Email an invited person their link (server/mail). The outcome goes back to the page, which says whether an email
 * went out; when one did, the day is kept on the invite (`emailedOn`). Never throws: the invite is already saved.
 */
async function emailInvite(orgId: string, state: Awaited<ReturnType<typeof loadState>>, invite: NonNullable<ReturnType<typeof findInvite>>, url: string, userId: string) {
  const c = invite.contact;
  const contact = c.first || c.last || c.email || c.phone ? { name: `${c.first} ${c.last}`.trim(), email: c.email, phone: c.phone } : null;
  const mail = await deliver(inviteEmail({ to: invite.email, first: invite.first, business: invite.business, due: invite.due, url, contact }));
  if (mail === "sent" && markInviteEmailed(state, invite.id, todayIso())) await saveState(orgId, state, userId);
  return mail;
}

/**
 * "Resend invite" in an "Invite sent" row's menu on the Onboarding list: a fresh secret link for someone who hasn't
 * sent their details yet. The link made before stops working. As with Send invite, the new link is emailed to them
 * when email is set up, and shown once either way.
 */
export async function newInviteLinkAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { userId, access } = await editableBusiness(formData);
  if (!access) return { error: "Your account can't change invites for this business." };
  const state = await loadState(access.id);
  const { key, keyHash } = newInviteKey();
  const invite = setInviteKey(state, String(formData.get("invite") ?? ""), keyHash);
  if (!invite) return { error: "This invite can't have a new link: it is gone, or their details have already arrived. Reload the page." };
  if (!invite.business) invite.business = access.name;
  await saveState(access.id, state, userId);
  const url = inviteLink(access.id, invite.id, key);
  const mail = await emailInvite(access.id, state, invite, url, userId);
  revalidateEmployees(access.id);
  return { link: { url, email: invite.email, name: invite.first }, mail };
}

/**
 * "Save and continue" on the Review of what an invited person sent (/o/[id]/employees/onboarding/[inviteId], user
 * request 2026-12-10, from Xero): the person goes on file with everything they sent, straight from the invite (the
 * page never carries the TFN or the account number), and the invite comes off the Onboarding list. Then the person
 * lands on the employee's own page, on Employment, to finish their setup. The hidden `invite` names the invite.
 */
export async function approveInviteAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { userId, who, access } = await editableBusiness(formData);
  if (!access) return { error: "Your account can't add employees to this business." };

  const state = await loadState(access.id);
  const today = todayIso();
  const moved = approveInvite(state, String(formData.get("invite") ?? ""), today);
  if (!moved.ok) return { error: moved.error };
  logChange(moved.employee, today, who, "Added to Payroll from their self-onboarding");
  await saveState(access.id, state, userId);
  revalidateEmployees(access.id);
  redirect(`/o/${access.id}/employees/${encodeURIComponent(moved.employee.id)}?tab=employment&added=1`);
}

/**
 * "Show" beside the bank account number on an invite's Review (user request 2026-12-10, from the Review's design
 * image, which has the button): the number the invited person gave, whole. The Review page itself only ever
 * carries it masked; it comes from here, on the press, and only for someone who may edit the business.
 */
export async function showInviteAccountAction(formData: FormData): Promise<{ account?: string; error?: string }> {
  const { access } = await editableBusiness(formData);
  if (!access) return { error: "Your account can't see this." };
  const state = await loadState(access.id);
  const account = findInvite(state, String(formData.get("invite") ?? ""))?.answers?.bank.account;
  return account ? { account } : { error: "That number isn't there any more. Reload the page." };
}

/**
 * "Switch to manual" in an invite's menu on the Onboarding list (user request 2026-12-10, from Xero): the invite is
 * cancelled and the person goes on file from its name and email alone, so they show under Current with "Update
 * details". The list stays open and says so with Xero's words.
 */
export async function switchToManualAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { userId, who, access } = await editableBusiness(formData);
  if (!access) return { error: "Your account can't change invites for this business." };

  const state = await loadState(access.id);
  const today = todayIso();
  const moved = switchInviteToManual(state, String(formData.get("invite") ?? ""), today);
  if (!moved.ok) return { error: moved.error };
  logChange(moved.employee, today, who, "Added to Payroll from their onboarding invite (switched to manual setup)");
  await saveState(access.id, state, userId);
  revalidateEmployees(access.id);
  return { notice: "Onboarding request deleted successfully" };
}

/**
 * "Reject and discard" on the Review (user request 2026-12-10, from Xero's question): what the person sent is
 * deleted for good and the invite is cancelled; the person goes on file from the invite's name and email alone, so
 * they show under Current with "Update details". Then back to the Onboarding list, which says so.
 */
export async function rejectInviteAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { userId, who, access } = await editableBusiness(formData);
  if (!access) return { error: "Your account can't change invites for this business." };

  const state = await loadState(access.id);
  const today = todayIso();
  const moved = rejectInvite(state, String(formData.get("invite") ?? ""), today);
  if (!moved.ok) return { error: moved.error };
  logChange(moved.employee, today, who, "Added to Payroll from their onboarding invite (their self-onboarding details were rejected and discarded)");
  await saveState(access.id, state, userId);
  revalidateEmployees(access.id);
  redirect(`/o/${access.id}/employees?tab=onboarding&removed=1`);
}

/**
 * "Delete employee" in an invite's menu on the Onboarding list: the invite, with anything the person typed on it,
 * comes off the list. Nobody is added. The answer is a note for the list to show.
 */
export async function deleteInviteAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { userId, access } = await editableBusiness(formData);
  if (!access) return { error: "Your account can't change invites for this business." };
  const state = await loadState(access.id);
  if (removeInviteFromState(state, String(formData.get("invite") ?? ""))) {
    await saveState(access.id, state, userId);
    revalidateEmployees(access.id);
  }
  // an invite already gone ends the same way
  return { notice: "Onboarding request deleted successfully" };
}

/**
 * The employee's own page, Bank accounts: the account they are paid into. `bname`, `bsb` and `bacc`; a blank
 * account number keeps the one on file (the form never receives it, only its last three digits). `remove` = "on"
 * takes the account off their file.
 */
export async function setBankAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { userId, who, access } = await editableBusiness(formData);
  if (!access) return { error: "Your account can't change employees for this business." };
  const id = String(formData.get("id") ?? "");
  const values = { bname: String(formData.get("bname") ?? ""), bsb: String(formData.get("bsb") ?? "") };
  const state = await loadState(access.id);
  const on = state.emps.find((x) => x.id === id);
  if (!on) return { error: "Employee not found. Reload the page.", values };

  if (formData.get("remove") === "on") {
    setBankInState(state, id, null);
    logChange(on, todayIso(), who, "Bank account removed");
    await saveState(access.id, state, userId);
    revalidateEmployees(access.id);
    return { notice: `${on.name}'s bank account is removed.` };
  }
  const typed = String(formData.get("bacc") ?? "").trim();
  const checked = checkBank({ name: values.bname, bsb: values.bsb, account: typed || on.bank?.account || "" });
  if (!checked.ok) return { fieldErrors: checked.fieldErrors, values };
  setBankInState(state, id, checked.bank);
  logChange(on, todayIso(), who, "Bank account saved");
  await saveState(access.id, state, userId);
  revalidateEmployees(access.id);
  return { notice: `${on.name}'s bank account is saved.` };
}
