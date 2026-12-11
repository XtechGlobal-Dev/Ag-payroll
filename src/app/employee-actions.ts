"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { orgAccess, type OrgAccess } from "@server/auth/access";
import { requireUser, getSession } from "@server/auth/dal";
import { inviteEmail } from "@server/mail/invite-email";
import { deliver, mailOn } from "@server/mail/mail";
import { payslipEmail } from "@server/mail/payslip-email";
import { portalEmail } from "@server/mail/portal-email";
import { inviteLink, newInviteKey } from "@server/onboard/link";
import { staffLink } from "@server/onboard/staff";
import {
  abaFile,
  abaName,
  addEmployeeToState,
  addInviteToState,
  addPersonToState,
  applyJournal,
  applyPayRates,
  applySetting,
  applySheet,
  applySuper,
  applyStp,
  applyStpDetails,
  applyTab,
  approveAllLeave,
  approveInvite,
  bankPlanOf,
  carryLog,
  checkImportRows,
  checkInvite,
  checkNewEmployee,
  checkPayRates,
  checkPersonal,
  checkPhoto,
  checkStpDetails,
  discardParked,
  employerOf,
  findInvite,
  IMPORT_MAX_ROWS,
  importPeopleToState,
  invitePortal,
  isIsoDay,
  logBiz,
  logChange,
  logRun,
  markInviteEmailed,
  markSent,
  money,
  noteRun,
  onFileKeys,
  openParked,
  payRunOf,
  PERSONAL_FIELDS,
  personalChanges,
  personalFormOf,
  rejectInvite,
  removeEmployeeFromState,
  removeInviteFromState,
  removePortal,
  revertRun,
  splitName,
  setInviteKey,
  runOpen,
  setPhotoInState,
  settingItem,
  sheetItem,
  sheetWhat,
  STP_FIELDS,
  stpReportOf,
  superFileOf,
  switchInviteToManual,
  todayIso,
  undoExtra,
  updateEmployeeInState,
  updatePersonalInState,
  type AppState,
  type StpReport,
  type TabContext,
} from "@server/payroll";
import { ledgerAccounts, type LedgerAccount } from "@server/store/account-store";
import { deleteFilesOf } from "@server/store/file-store";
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
  revalidatePath(`/o/${orgId}/pay-runs/all`);
  revalidatePath("/o/[clientId]/pay-runs/[runId]", "page");
  revalidatePath(`/o/${orgId}/super`);
  revalidatePath(`/o/${orgId}/stp`);
  revalidatePath(`/o/${orgId}/history`);
  revalidatePath(`/o/${orgId}/setup`);
  revalidatePath("/o/[clientId]/reports/[report]", "page");
  revalidatePath(`/o/${orgId}/leave`);
  revalidatePath(`/o/${orgId}/timesheets`);
  revalidatePath("/o/[clientId]/timesheets/[sheetId]", "page");
  revalidatePath(`/o/${orgId}/settings`);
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
    notice: state.run?.ids.includes(e.id)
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
  const done = applyStpDetails(state, id, checked.input, todayIso());
  if (!done) return { error: "Employee not found. Go back to the list.", values: back };
  logChange(done.employee, todayIso(), who, "Employment and tax details updated (employment type, income type, TFN)", { at: new Date().toISOString() });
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
  const id = String(formData.get("id") ?? "");
  const old = state.emps.find((x) => x.id === id);
  const before = old ? personalFormOf(old) : {};
  const e = updatePersonalInState(state, id, checked.input);
  if (!e) return { error: "Employee not found. Reload the page.", values };
  logChange(e, todayIso(), who, "Personal details updated", { at: new Date().toISOString(), tab: "details", lines: personalChanges(before, personalFormOf(e)) });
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
  const { userId, who, access } = await editableBusiness(formData);
  if (!access) return { error: "Your account can't delete employees from this business." };
  const state = await loadState(access.id);
  const done = removeEmployeeFromState(state, String(formData.get("id") ?? ""));
  if (!done.ok) return { error: done.error };
  logBiz(state, { now: new Date().toISOString(), who }, { type: "Employee", item: "Employee", emp: done.employee.name, what: "Deleted from Payroll" });
  await saveState(access.id, state, userId);
  await deleteFilesOf(access.id, done.employee.id);
  revalidateEmployees(access.id);
  // back to the list, which says so (their own page no longer exists)
  redirect(`/o/${access.id}/employees?deleted=1`);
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
  const inRun = runOpen(state) && changed.some((e) => state.run?.ids.includes(e.id));
  return { notice: inRun ? `${subject} updated. The open pay run is back in draft: check their pay there.` : `${subject} updated.` };
}

const INVITE_FIELDS = ["payee", "income", "first", "last", "email", "due", "cfirst", "clast", "cemail", "cphone"] as const;

/**
 * "Send invite" on the self-onboarding invite page (/o/[id]/employees/invite). The form is checked and the invite
 * is kept on the business's document (server/payroll/invite.ts), with a new secret link to the invited person's
 * own page (server/onboard/link.ts). The answer carries that link, once: Payroll has no email provider yet, so
 * the firm sends it itself, and the page says so. A contractor's invite is not kept, because contractors can't
 * self-onboard yet; the form says so and keeps what was typed.
 */
export async function sendInviteAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { userId, who, access } = await editableBusiness(formData);
  if (!access) return { error: "Your account can't invite people to this business." };

  const values = Object.fromEntries(INVITE_FIELDS.map((f) => [f, String(formData.get(f) ?? "")]));
  const today = todayIso();
  const checked = checkInvite(values, today);
  if (!checked.ok) return { fieldErrors: checked.fieldErrors, values };
  if (checked.input.payee === "contractor") return { notice: "Contractors can't self-onboard yet, so this invite was not saved or sent. Use Add manually, then choose Contractor on their Employment tab.", values };

  const state = await loadState(access.id);
  const { key, keyHash } = newInviteKey();
  const added = addInviteToState(state, checked.input, { id: randomUUID(), today, who, business: access.name, keyHash });
  if (!added.ok) return { fieldErrors: added.fieldErrors, values };
  logInvite(state, who, added.invite, "Invited to self-onboard");
  // saved before the email goes, so the link already works when it arrives
  await saveState(access.id, state, userId);
  const { id, first, last, email } = added.invite;
  const url = inviteLink(access.id, id, key);
  const mail = await emailInvite(access.id, state, added.invite, url, userId);
  revalidateEmployees(access.id);
  return { notice: `${first} ${last}`.trim(), link: { url, email, name: first }, mail };
}

/** A line about an invite in the business's history. */
function logInvite(state: AppState, who: string, x: { first: string; last: string } | null | undefined, what: string) {
  logBiz(state, { now: new Date().toISOString(), who }, { type: "Onboarding", item: "Self-onboarding", emp: x ? `${x.first} ${x.last}`.trim() : "", what });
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
  const { userId, who, access } = await editableBusiness(formData);
  if (!access) return { error: "Your account can't change invites for this business." };
  const state = await loadState(access.id);
  const { key, keyHash } = newInviteKey();
  const invite = setInviteKey(state, String(formData.get("invite") ?? ""), keyHash);
  if (!invite) return { error: "This invite can't have a new link: it is gone, or their details have already arrived. Reload the page." };
  if (!invite.business) invite.business = access.name;
  logInvite(state, who, invite, "New invite link made");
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
  const { userId, who, access } = await editableBusiness(formData);
  if (!access) return { error: "Your account can't change invites for this business." };
  const state = await loadState(access.id);
  const invite = findInvite(state, String(formData.get("invite") ?? ""));
  if (removeInviteFromState(state, String(formData.get("invite") ?? ""))) {
    logInvite(state, who, invite, "Invite deleted");
    await saveState(access.id, state, userId);
    revalidateEmployees(access.id);
  }
  // an invite already gone ends the same way
  return { notice: "Onboarding request deleted successfully" };
}

/**
 * A Save on one of the employee page's tabs (rules in server/payroll/employee-tabs.ts): `op` names the change and
 * `data` is what the page sent, which is checked there. Account numbers and TFNs come in, and never go back out.
 */
export async function employeeTabAction(companyId: string, id: string, op: string, data: unknown): Promise<FormState> {
  const form = new FormData();
  form.set("companyId", String(companyId));
  const { userId, who, access } = await editableBusiness(form);
  if (!access) return { error: "Your account can't change employees for this business." };
  const state = await loadState(access.id);
  const done = applyTab(state, String(id), String(op), data, { today: todayIso(), now: new Date().toISOString(), who, newId: randomUUID });
  if (!done.ok) return { error: done.error, fieldErrors: done.fieldErrors };
  await saveState(access.id, state, userId);
  revalidateEmployees(access.id);
  return { notice: done.notice };
}

/** "Approve all" on the Leave page. */
export async function approveAllLeaveAction(companyId: string): Promise<FormState> {
  return changeState(companyId, "leave", (state, ctx) => approveAllLeave(state, ctx));
}

/** A change on the Timesheets pages (rules in server/payroll/timesheets.ts). `id` is the timesheet that was made. */
export async function timesheetAction(companyId: string, op: string, data: unknown): Promise<FormState & { id?: string }> {
  let id: string | undefined;
  const answer = await changeState(companyId, "timesheets", (state, ctx) => {
    const about = sheetItem(state, data);
    const done = applySheet(state, String(op), data, ctx);
    if (done.ok) {
      id = done.id;
      logBiz(state, ctx, { type: "Timesheet", ...(id ? sheetItem(state, { id }) : about), what: sheetWhat(String(op)) });
    }
    return done;
  });
  return { ...answer, ...(id ? { id } : {}) };
}

/** The business's accounts in Accountant Genie, for the account boxes; empty when they can't be read (the box still takes a code). */
export async function accountsAction(companyId: string): Promise<LedgerAccount[]> {
  await requireUser();
  const session = await getSession();
  const access = session ? await orgAccess(session, String(companyId)) : null;
  return session && access ? ledgerAccounts(session, access.id) : [];
}

/** A change on Payroll settings (rules in server/payroll/pay-settings.ts). */
export async function settingsAction(companyId: string, op: string, data: unknown): Promise<FormState> {
  return changeState(companyId, "payroll settings", (state, ctx) => {
    const done = applySetting(state, String(op), data, ctx.newId);
    // its message says what happened, up to the part about the open pay run
    if (done.ok) logBiz(state, ctx, { type: "Payroll settings", item: settingItem(String(op)), what: done.notice.replace(/\.( The open pay run.*)?$/, "") });
    return done;
  });
}

/** The staff portal: gives an employee their private link (shown once, and emailed when email is set up), or takes their access away. */
export async function portalAction(companyId: string, id: string, op: string): Promise<FormState> {
  const form = new FormData();
  form.set("companyId", String(companyId));
  const { userId, who, access } = await editableBusiness(form);
  if (!access) return { error: "Your account can't invite people to this business." };
  const state = await loadState(access.id);
  const e = state.emps.find((x) => x.id === String(id));
  if (!e) return { error: "Employee not found. Reload the page." };
  const ctx = { today: todayIso(), now: new Date().toISOString(), who };
  if (op === "remove") {
    if (!removePortal(e, ctx)) return { error: "They have no access. Reload the page." };
    await saveState(access.id, state, userId);
    revalidateEmployees(access.id);
    return { notice: `${e.name} can't open the staff portal any more.` };
  }
  if (op !== "invite") return { error: "That can't be done here. Reload the page." };
  const email = e.email?.trim();
  if (!email) return { error: "Add their email address first." };
  const { key, keyHash } = newInviteKey();
  invitePortal(e, keyHash, ctx);
  // saved before the email goes, so the link already works when it arrives
  await saveState(access.id, state, userId);
  revalidateEmployees(access.id);
  const url = staffLink(access.id, e.id, key);
  const first = e.personal?.first || splitName(e.name).first || e.name;
  const mail = await deliver(portalEmail({ to: email, first, business: access.name, url }));
  return { link: { url, email, name: first }, mail };
}

/** A pay run: a draft put aside is opened or discarded, a confirmed one reverted to draft or taken back, or a note written on it (rules in server/payroll/pay-runs.ts, run-log.ts). */
export async function payRunAction(companyId: string, op: string, data: unknown): Promise<FormState> {
  const cal = String((data as { cal?: unknown } | null)?.cal ?? "");
  const run = String((data as { run?: unknown } | null)?.run ?? "");
  return changeState(companyId, "pay runs", (state, ctx) => {
    if (op === "open") {
      const done = openParked(state, cal);
      carryLog(state);
      return done;
    }
    if (op === "discard" || op === "undo") {
      const done = op === "discard" ? discardParked(state, cal) : undoExtra(state, run);
      if (done.ok) logBiz(state, ctx, { type: "Pay run", item: op === "discard" ? "Draft pay run" : "Unscheduled pay run", what: op === "discard" ? "Draft deleted" : "Taken back" });
      return done;
    }
    if (op === "revert") {
      const done = revertRun(state, run);
      carryLog(state);
      if (done.ok && state.run?.id) logRun(state, state.run.id, ctx, "Reverted to draft");
      return done;
    }
    if (op === "note") return payRunOf(state, run) || state.run?.id === run ? noteRun(state, run, (data as { text?: unknown } | null)?.text, ctx) : { ok: false, error: "That pay run is gone. Reload the page." };
    return { ok: false, error: "That can't be done here. Reload the page." };
  });
}

/**
 * "Download bank file" on a confirmed pay run: the file that pays everyone's wages (rules in server/payroll/aba.ts).
 * `day` is when the money should arrive. It is the one thing Payroll hands out with whole account numbers in it.
 */
export async function bankFileAction(companyId: string, runId: string, day: string): Promise<FormState> {
  const form = new FormData();
  form.set("companyId", String(companyId));
  const { userId, who, access } = await editableBusiness(form);
  if (!access) return { error: "Your account can't pay wages for this business." };
  const state = await loadState(access.id);
  const file = payRunOf(state, String(runId));
  if (!file) return { error: "That pay run is gone. Reload the page." };
  const from = state.settings.payFrom;
  if (!from) return { error: "Add the account wages are paid from in Payroll settings first." };
  if (!isIsoDay(String(day)) || String(day) < todayIso()) return { fieldErrors: { day: ["Choose today or a day after it."] } };
  const plan = bankPlanOf(state, file.pays, from, access.name);
  if (!plan.payments.length) return { error: "Nobody in this pay run can be paid by bank file." };
  markSent(state, file.row.id, { bank: { on: todayIso(), by: who } });
  logRun(state, file.row.id, { now: new Date().toISOString(), who }, "Bank file downloaded", money(plan.total));
  await saveState(access.id, state, userId);
  revalidateEmployees(access.id);
  return { file: { name: abaName(String(day)), text: abaFile(from, access.name, String(day), plan.payments) }, notice: "The bank file is downloaded. Upload it to your bank." };
}

/** How many payslips go out at a time. */
const MAIL_AT_ONCE = 5;

/** "Email payslips" on a confirmed pay run: each of these people gets their own, at the address on their file. */
export async function payslipMailAction(companyId: string, runId: string, ids: readonly string[]): Promise<FormState> {
  const form = new FormData();
  form.set("companyId", String(companyId));
  const { userId, who, access } = await editableBusiness(form);
  if (!access) return { error: "Your account can't email payslips for this business." };
  if (!mailOn()) return { error: "Email isn't set up for Payroll yet." };
  const state = await loadState(access.id);
  const file = payRunOf(state, String(runId));
  if (!file) return { error: "That pay run is gone. Reload the page." };
  const wanted = new Set(Array.isArray(ids) ? ids.map(String) : []);
  const employer = employerOf(state, access);
  const messages = file.pays.flatMap((p) => {
    const e = state.emps.find((x) => x.id === p.id);
    const to = e?.email?.trim();
    if (!e || !to || !wanted.has(p.id)) return [];
    return [{ id: p.id, name: p.name, message: payslipEmail({ to, first: e.personal?.first || splitName(e.name).first || e.name, name: p.name, employer, slip: p.slip }) }];
  });
  if (!messages.length) return { error: "None of them has an email address." };
  const sent: Record<string, string> = {};
  const failed: string[] = [];
  for (let i = 0; i < messages.length; i += MAIL_AT_ONCE)
    await Promise.all(
      messages.slice(i, i + MAIL_AT_ONCE).map(async (m) => {
        if ((await deliver(m.message)) === "sent") sent[m.id] = todayIso();
        else failed.push(m.name);
      }),
    );
  const n = Object.keys(sent).length;
  if (n) {
    // read again: sending took a while, and something else may have been saved meanwhile
    const now = await loadState(access.id);
    markSent(now, file.row.id, { mail: sent });
    logRun(now, file.row.id, { now: new Date().toISOString(), who }, "Payslips emailed", n === 1 ? "1 payslip" : `${n} payslips`);
    await saveState(access.id, now, userId);
    revalidateEmployees(access.id);
  }
  if (failed.length) return { error: `${n ? `${n} emailed. ` : ""}These couldn't be sent: ${failed.join(", ")}. Check their email addresses, then try again.` };
  return { notice: n === 1 ? "The payslip is emailed." : `${n} payslips are emailed.` };
}

/** "Download super file" on a confirmed pay run: what the business's clearing house pays the funds from (rules in server/payroll/super-file.ts). */
export async function superFileAction(companyId: string, runId: string): Promise<FormState> {
  const form = new FormData();
  form.set("companyId", String(companyId));
  const { access } = await editableBusiness(form);
  if (!access) return { error: "Your account can't pay super for this business." };
  const done = superFileOf(await loadState(access.id), String(runId), access);
  if (!done.ok) return { error: done.error };
  const { name, text, people, out } = done.file;
  return { file: { name, text }, left: out, notice: `The super file is downloaded, for ${people === 1 ? "1 employee" : `${people} employees`}.` };
}

/** What these changes are called in a pay run's history. */
const RUN_NOTES: Record<string, string> = {
  file: "Marked as reported to the ATO",
  unfile: "Marked as not reported to the ATO",
  ready: "ATO report saved as ready to lodge",
  unready: "ATO report no longer ready to lodge",
  paid: "Super marked as paid",
  unpaid: "Super marked as not paid",
  enter: "Journal marked as entered",
  unenter: "Journal marked as not entered",
};
/** Writes a change that went through in the history of each pay run it was about. */
function noted<T extends { ok: boolean }>(state: AppState, op: string, data: unknown, ctx: TabContext, done: T): T {
  const d = (data && typeof data === "object" ? data : {}) as { run?: unknown; runs?: unknown };
  const what = RUN_NOTES[op];
  if (!done.ok || !what) return done;
  for (const id of new Set([...(Array.isArray(d.runs) ? d.runs : []), ...(d.run ? [d.run] : [])].map(String))) if (payRunOf(state, id)) logRun(state, id, ctx, what);
  return done;
}

/** A change on the Superannuation page (rules in server/payroll/super-page.ts). */
export async function superAction(companyId: string, op: string, data: unknown): Promise<FormState> {
  return changeState(companyId, "superannuation", (state, ctx) => noted(state, op, data, ctx, applySuper(state, String(op), data, ctx)));
}

/** A change on the Single Touch Payroll page (rules in server/payroll/stp-year.ts). */
export async function stpAction(companyId: string, op: string, data: unknown): Promise<FormState> {
  return changeState(companyId, "Single Touch Payroll", (state, ctx, access) => {
    const done = noted(state, op, data, ctx, applyStp(state, String(op), data, { ...ctx, abn: access.abn }));
    // what isn't about a pay run, which has its own history
    if (done.ok && !RUN_NOTES[op]) logBiz(state, ctx, { type: "Single Touch Payroll", item: op === "payer" ? "Setup" : "Finalisation", what: done.notice.replace(/\.$/, "") });
    return done;
  });
}

/** A pay run's report to the ATO (rules in server/payroll/stp-file.ts), read when its pop-up opens. Null when there is none. */
export async function stpReportAction(companyId: string, runId: string): Promise<StpReport | null> {
  await requireUser();
  const session = await getSession();
  const access = session ? await orgAccess(session, String(companyId)) : null;
  return access ? stpReportOf(await loadState(access.id), String(runId), access.abn) : null;
}

/** A pay run's journal marked as entered in Accountant Genie, or not (rules in server/payroll/journal.ts). */
export async function journalAction(companyId: string, op: string, data: unknown): Promise<FormState> {
  return changeState(companyId, "pay runs", (state, ctx) => noted(state, op, data, ctx, applyJournal(state, String(op), data, ctx, (id) => !!payRunOf(state, id))));
}

/** Loads the business's document, makes one change to it and, when it was accepted, saves it. */
async function changeState(
  companyId: string,
  what: string,
  change: (state: AppState, ctx: TabContext, access: OrgAccess) => { ok: true; notice: string } | { ok: false; error?: string; fieldErrors?: Record<string, string[]> },
): Promise<FormState> {
  const form = new FormData();
  form.set("companyId", String(companyId));
  const { userId, who, access } = await editableBusiness(form);
  if (!access) return { error: `Your account can't change ${what} for this business.` };
  const state = await loadState(access.id);
  const done = change(state, { today: todayIso(), now: new Date().toISOString(), who, newId: randomUUID }, access);
  if (!done.ok) return { error: done.error, fieldErrors: done.fieldErrors };
  await saveState(access.id, state, userId);
  revalidateEmployees(access.id);
  return { notice: done.notice };
}
