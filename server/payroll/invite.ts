import { applyOnboardToEmployee, cleanAccount, cleanAnswers, cleanDraft, type OnboardAccount, type OnboardAnswers, type OnboardDraft } from "./onboard";
import { addPersonToState, checkPersonal } from "./profile";
import type { AppState, Employee } from "./types";

/**
 * "Invite to self-onboard" (Employees page, Onboarding tab): the invite form's lists and checks, and the invites
 * kept on the business's document (user request 2026-12-09, from a design image of the Onboarding list). Pure.
 *
 * An invite is saved and listed under Onboarding. It has a secret link (only its hash is kept, `keyHash`) to the
 * invited person's own page, where they fill in their details (`onboard.ts`); "Review" then opens the invite as a
 * New employee form to finish and save. Nothing is emailed: Payroll has no email provider yet, so the firm sends
 * the link itself, and the screens say so (`sendInviteAction`).
 */

/** Who is being invited: someone on the payroll, or someone who runs their own business. */
export type PayeeType = "employee" | "contractor";

export interface IncomeType {
  /** The ATO's Single Touch Payroll Phase 2 income type code. */
  code: string;
  label: string;
}

/** Single Touch Payroll Phase 2 income types, by who is being paid. */
export const INCOME_TYPES: Record<PayeeType, readonly IncomeType[]> = {
  employee: [
    { code: "SAW", label: "Salary and wages" },
    { code: "CHP", label: "Closely held payees" },
    { code: "WHM", label: "Working holiday makers" },
    { code: "SWP", label: "Seasonal worker programme" },
    { code: "FEI", label: "Foreign employment income" },
    { code: "IAA", label: "Inbound assignees to Australia" },
  ],
  contractor: [
    { code: "VOL", label: "Voluntary agreement" },
    { code: "LAB", label: "Labour hire" },
    { code: "OSP", label: "Other specified payments" },
  ],
};

export interface InviteInput {
  payee: PayeeType;
  /** Income type code. */
  income: string;
  first: string;
  last: string;
  email: string;
  /** The date they need to finish by, YYYY-MM-DD. */
  due: string;
  /** Who they can ask; every part is optional. */
  contact: { first: string; last: string; email: string; phone: string };
}

export type InviteCheck = { ok: true; input: InviteInput } | { ok: false; fieldErrors: Record<string, string[]> };

const text = (v: unknown, max = 120): string => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** A real calendar day written YYYY-MM-DD (31 February is not one). */
function isDay(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/**
 * Check the invite form. Field names match the form's inputs: `payee`, `income`, `first`, `last`, `email`, `due`,
 * and the contact person's `cfirst`, `clast`, `cemail`, `cphone`. `today` is YYYY-MM-DD.
 */
export function checkInvite(raw: Record<string, unknown>, today: string): InviteCheck {
  const errors: Record<string, string[]> = {};
  const payeeRaw = String(raw.payee ?? "");
  const payee: PayeeType = payeeRaw === "contractor" ? "contractor" : "employee";
  const who = payee === "contractor" ? "contractor" : "employee";
  const income = String(raw.income ?? "");
  const first = text(raw.first, 60);
  const last = text(raw.last, 60);
  const email = text(raw.email, 120);
  const due = String(raw.due ?? "").trim();
  const contact = { first: text(raw.cfirst, 60), last: text(raw.clast, 60), email: text(raw.cemail, 120), phone: text(raw.cphone, 30) };

  if (payeeRaw !== "employee" && payeeRaw !== "contractor") errors.payee = ["Choose employee or contractor."];
  if (!INCOME_TYPES[payee].some((t) => t.code === income)) errors.income = ["Choose an income type."];
  if (!first) errors.first = [`Enter your ${who}'s first name.`];
  if (!last) errors.last = [`Enter your ${who}'s last name.`];
  if (!email) errors.email = [`Enter your ${who}'s email address.`];
  else if (!EMAIL.test(email)) errors.email = ["Enter an email address like name@example.com."];
  if (!due) errors.due = ["Choose the date they need to finish by."];
  else if (!isDay(due)) errors.due = ["Enter a date, day first, like 24/12/2026."];
  else if (due < today) errors.due = ["Choose today or a later date."];
  if (contact.email && !EMAIL.test(contact.email)) errors.cemail = ["Enter an email address like name@example.com, or leave it blank."];
  if (contact.phone && (!/^\+?[\d\s()-]+$/.test(contact.phone) || contact.phone.replace(/\D/g, "").length < 6 || contact.phone.replace(/\D/g, "").length > 15))
    errors.cphone = ["Enter a phone number with 6 to 15 digits, or leave it blank."];

  if (Object.keys(errors).length) return { ok: false, fieldErrors: errors };
  return { ok: true, input: { payee, income, first, last, email, due, contact } };
}

/** An invite kept on the business's document until it is reviewed (and the person added) or deleted. */
export interface Invite extends InviteInput {
  id: string;
  /** The day it was saved, YYYY-MM-DD. The list calls it "Invite sent". */
  sentOn: string;
  /** The last day a mail server took their invite email, YYYY-MM-DD; absent when none has gone out. */
  emailedOn?: string;
  /** Who saved it (their name, as in an employee's history). */
  by: string;
  /** The business's name, for the invited person's page (they have no sign-in to look it up with). */
  business: string;
  /**
   * SHA-256 of the secret in the invited person's link, in hex. The secret itself is shown once and never kept, so
   * nobody who can read the document can open the link. "" = no link works (an invite saved before links existed).
   */
  keyHash: string;
  /** "Activate your account" on their link: the password (hashed) and phone number they set; absent until then. */
  account?: OnboardAccount;
  /** Their answers so far, saved step by step; absent until they save one, and dropped once they send. */
  draft?: OnboardDraft;
  /** What the invited person sent from their page; absent until they do. */
  answers?: OnboardAnswers;
}

/**
 * Where an invite stands (user request 2026-12-10, from Xero's Onboarding list): "Invite sent" until the invited
 * person opens their link and sets their password, "In progress" while they fill in their details, and "Ready to
 * review" once they have sent them. The due date changes nothing here: there is no "Overdue".
 */
export type InviteStatus = "sent" | "progress" | "ready";
export const INVITE_STATUS_LABEL: Record<InviteStatus, string> = { sent: "Invite sent", progress: "In progress", ready: "Ready to review" };

export const inviteStatus = (v: Pick<Invite, "answers" | "account" | "draft">): InviteStatus => (v.answers ? "ready" : v.account || v.draft ? "progress" : "sent");

/** One line of the Onboarding list. */
export interface InviteRow {
  id: string;
  first: string;
  last: string;
  name: string;
  email: string;
  sentOn: string;
  due: string;
  status: InviteStatus;
}

const str = (v: unknown): string => (typeof v === "string" ? v : "");

/** The invites in a saved document, with anything that isn't an invite dropped (the document comes from a browser). */
export function cleanInvites(v: unknown): Invite[] {
  if (!Array.isArray(v)) return [];
  const out: Invite[] = [];
  for (const x of v as Partial<Invite>[]) {
    if (!x || typeof x !== "object" || !str(x.id) || !str(x.first) || !isDay(str(x.due)) || !isDay(str(x.sentOn))) continue;
    if (out.some((o) => o.id === x.id)) continue;
    const c = (x.contact ?? {}) as Partial<InviteInput["contact"]>;
    out.push({
      id: str(x.id),
      payee: x.payee === "contractor" ? "contractor" : "employee",
      income: str(x.income),
      first: text(x.first, 60),
      last: text(x.last, 60),
      email: text(x.email, 120),
      due: str(x.due),
      contact: { first: text(c.first, 60), last: text(c.last, 60), email: text(c.email, 120), phone: text(c.phone, 30) },
      sentOn: str(x.sentOn),
      ...(isDay(str(x.emailedOn)) ? { emailedOn: str(x.emailedOn) } : {}),
      by: text(x.by, 120),
      business: text(x.business, 160),
      keyHash: /^[0-9a-f]{64}$/.test(str(x.keyHash)) ? str(x.keyHash) : "",
      ...(cleanAccount(x.account) ? { account: cleanAccount(x.account)! } : {}),
      ...(cleanDraft(x.draft) ? { draft: cleanDraft(x.draft)! } : {}),
      ...(cleanAnswers(x.answers) ? { answers: cleanAnswers(x.answers)! } : {}),
    });
  }
  return out;
}

/** The Onboarding list: every invite on file, first name A to Z. */
export function invitesOf(state: AppState): InviteRow[] {
  return (state.invites ?? [])
    .map((v) => ({ id: v.id, first: v.first, last: v.last, name: `${v.first} ${v.last}`.trim(), email: v.email, sentOn: v.sentOn, due: v.due, status: inviteStatus(v) }))
    .sort((a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" }));
}

export const findInvite = (state: AppState, id: string): Invite | null => state.invites?.find((v) => v.id === id) ?? null;

export type AddInvite = { ok: true; invite: Invite } | { ok: false; fieldErrors: Record<string, string[]> };

/**
 * Keep a checked invite on the business's document. One invite per email address: a second one for the same
 * address is refused, so the list never shows the same person twice. An address that belongs to someone already
 * on file is refused too (2026-12-10): reviewing that invite would put the same person on file twice. `id` is made
 * by the caller (it must be new).
 */
export function addInviteToState(state: AppState, input: InviteInput, by: { id: string; today: string; who: string; business: string; keyHash: string }): AddInvite {
  const email = input.email.toLowerCase();
  const onFile = state.emps.find((e) => (e.email ?? "").trim().toLowerCase() === email);
  if (onFile) return { ok: false, fieldErrors: { email: [`This email address belongs to ${onFile.name || "an employee"}, who is already on file under Employees.`] } };
  const list = (state.invites ??= []);
  if (list.some((v) => v.email.toLowerCase() === email)) return { ok: false, fieldErrors: { email: ["This email address already has an invite. It is under Onboarding."] } };
  const invite: Invite = { ...input, contact: { ...input.contact }, id: by.id, sentOn: by.today, by: by.who, business: by.business, keyHash: by.keyHash };
  list.push(invite);
  return { ok: true, invite };
}

/** Take an invite off the document (reviewed and added, or deleted). Returns it, or null when the id isn't there. */
export function removeInviteFromState(state: AppState, id: string): Invite | null {
  const i = state.invites?.findIndex((v) => v.id === id) ?? -1;
  if (i < 0 || !state.invites) return null;
  const [gone] = state.invites.splice(i, 1);
  if (!state.invites.length) delete state.invites;
  return gone;
}

/** An invite that became an employee, or why it didn't. */
export type InviteMove = { ok: true; employee: Employee; invite: Invite } | { ok: false; error: string };

/**
 * "Switch to manual" on an invite that hasn't been answered yet (user request 2026-12-10, from Xero): the invite
 * is cancelled, so its link stops working and anything the person had typed so far is dropped, and they go on file
 * from the invite's name and email alone, as "Add manually" leaves someone (no pay rate, TFN or super fund). Once
 * their details have arrived it is refused: those are reviewed instead.
 */
export function switchInviteToManual(state: AppState, id: string, today: string): InviteMove {
  const invite = findInvite(state, id);
  if (!invite) return { ok: false, error: "This invite is no longer under Onboarding. Reload the page." };
  if (invite.answers) return { ok: false, error: `${invite.first} has already sent their details. Review them instead.` };
  const checked = checkPersonal({ first: invite.first, last: invite.last, email: invite.email }, today);
  if (!checked.ok) return { ok: false, error: "This invite's name or email can't go on file as it is. Delete it and add them manually." };
  const employee = addPersonToState(state, checked.input);
  removeInviteFromState(state, id);
  return { ok: true, employee, invite };
}

/**
 * "Reject and discard" on the Review of what an invited person sent (user request 2026-12-10, from Xero's "Reject
 * employee onboarding" question): the self-onboarding is cancelled and everything they sent is deleted for good,
 * and, as with Switch to manual, the person goes on file from the invite's own name and email alone, for the firm
 * to set up by hand. Refused until their details have arrived (before that it is Switch to manual).
 */
export function rejectInvite(state: AppState, id: string, today: string): InviteMove {
  const invite = findInvite(state, id);
  if (!invite) return { ok: false, error: "This invite is no longer under Onboarding. Go back to the list." };
  if (!invite.answers) return { ok: false, error: `${invite.first} hasn't sent their details yet.` };
  const checked = checkPersonal({ first: invite.first, last: invite.last, email: invite.email }, today);
  if (!checked.ok) return { ok: false, error: "This invite's name or email can't go on file as it is." };
  const employee = addPersonToState(state, checked.input);
  removeInviteFromState(state, id);
  return { ok: true, employee, invite };
}

/**
 * "Save and continue" on the Review of what an invited person sent: they go on file with all of it (personal
 * details, the TFN declaration, the super fund and the bank account) and the invite comes off the Onboarding list.
 * Refused until their details have arrived.
 */
export function approveInvite(state: AppState, id: string, today: string): InviteMove {
  const invite = findInvite(state, id);
  if (!invite) return { ok: false, error: "This invite is no longer under Onboarding. Go back to the list." };
  if (!invite.answers) return { ok: false, error: `${invite.first} hasn't sent their details yet.` };
  const checked = checkPersonal(invite.answers.personal, today);
  if (!checked.ok) return { ok: false, error: "Their personal details can't go on file as they are. Reject and discard them, then enter their details yourself." };
  const employee = addPersonToState(state, checked.input);
  applyOnboardToEmployee(employee, invite.answers);
  removeInviteFromState(state, id);
  return { ok: true, employee, invite };
}

/**
 * The Personal details form's values for an invite: the personal details the person sent, or, until they have, the
 * names and email the invite was made with.
 */
export function inviteFormOf(v: Invite): Record<string, string> {
  return v.answers ? { ...v.answers.personal } : { first: v.first, last: v.last, email: v.email };
}

/** Note that a mail server took an invite's email today. Null when the invite is gone. */
export function markInviteEmailed(state: AppState, id: string, today: string): Invite | null {
  const invite = findInvite(state, id);
  if (!invite) return null;
  invite.emailedOn = today;
  return invite;
}

/** Give an invite a new link (the hash of a new secret): the old link stops working. Null when it can't have one. */
export function setInviteKey(state: AppState, id: string, keyHash: string): Invite | null {
  const invite = findInvite(state, id);
  if (!invite || invite.answers) return null;
  invite.keyHash = keyHash;
  return invite;
}

/** An income type's name, for the review page ("Salary and wages"); the code itself when it isn't a known one. */
export function incomeLabel(v: Pick<Invite, "payee" | "income">): string {
  return INCOME_TYPES[v.payee].find((t) => t.code === v.income)?.label ?? v.income;
}
