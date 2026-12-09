import type { Invite } from "./invite";
import { checkBank, maskAccount, showBsb } from "./bank";
import { checkPersonal, PERSONAL_FIELDS } from "./profile";
import { maskTfn, tfnCheck, tfnDigits } from "./tfn";
import type { AppState, BankDetails, Employee } from "./types";

/**
 * Self-onboarding (user request 2026-12-09): what an invited person fills in themselves on their own page
 * (`/onboard/…`, opened from the invite's secret link, with no sign-in), and how it lands on their file. Pure.
 *
 * Four parts, the ones the invite page promises: personal details, tax details, superannuation and bank details,
 * then a last step to check them and send. What they send is kept on the invite (`Invite.answers`) until the firm
 * reviews it; "Add employee" there puts the person on file with all of it (`applyOnboardToEmployee`). They send
 * once: after that the link only says thanks, so a link passed on later shows nobody's details.
 */

export type OnboardStep = "personal" | "tax" | "super" | "bank" | "check";

/** `short` is the step's name in the row of steps, where the whole label doesn't fit. */
export const ONBOARD_STEPS: readonly { key: OnboardStep; label: string; short: string }[] = [
  { key: "personal", label: "Personal details", short: "Personal" },
  { key: "tax", label: "Tax details", short: "Tax" },
  { key: "super", label: "Superannuation", short: "Super" },
  { key: "bank", label: "Bank details", short: "Bank" },
  { key: "check", label: "Check and send", short: "Send" },
];

/** The personal details they give: the Personal details form's fields, without the job title (the firm sets that). */
export const ONBOARD_PERSONAL = PERSONAL_FIELDS.filter((f) => f !== "title");

/** Each step's inputs, by name. */
export const ONBOARD_FIELDS: Record<OnboardStep, readonly string[]> = {
  personal: ONBOARD_PERSONAL,
  tax: ["tfn", "notfn", "resident", "tft"],
  super: ["fund", "member", "nofund"],
  bank: ["bname", "bsb", "bacc"],
  check: ["agree"],
};
export const ONBOARD_INPUTS: readonly string[] = Object.values(ONBOARD_FIELDS).flat();

/** What an invited person sent. */
export interface OnboardAnswers {
  /** The day they sent it, yyyy-mm-dd. */
  on: string;
  /** Their personal details, by the Personal details form's field names. */
  personal: Record<string, string>;
  /** 9 digits, or "" when they don't have one yet. */
  tfn: string;
  /** Australian resident for tax purposes. */
  resident: boolean;
  /** They claim the tax-free threshold from this employer. */
  tft: boolean;
  /** "" when they don't have a fund yet. */
  fund: string;
  member: string;
  bank: BankDetails;
}

export type OnboardCheck = { ok: true; answers: OnboardAnswers } | { ok: false; fieldErrors: Record<string, string[]> };

const text = (v: unknown, max = 120): string => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const digits = (v: unknown): string => String(v ?? "").replace(/[\s-]/g, "");
const yesNo = (v: unknown): boolean | null => (v === "yes" ? true : v === "no" ? false : null);

/**
 * Check everything an invited person sends. Field names are `ONBOARD_INPUTS`; the boxes (`notfn`, `nofund`,
 * `agree`) are "on" when ticked, and `resident` and `tft` are "yes" or "no". `today` is yyyy-mm-dd.
 */
export function checkOnboard(raw: Record<string, unknown>, today: string): OnboardCheck {
  const errors: Record<string, string[]> = {};

  // personal details: the firm's own check, plus what a new employee has to give
  const personal = checkPersonal({ ...raw, title: "" }, today);
  if (!personal.ok) Object.assign(errors, personal.fieldErrors);
  if (errors.first) errors.first = ["Enter your first name."];
  if (errors.last) errors.last = ["Enter your last name."];
  // the firm's form lets these two stay blank; here they are needed
  for (const name of ["mobile", "email"]) if (errors[name]) errors[name] = errors[name].map((m) => m.replace(", or leave it blank.", "."));
  const need: [string, string][] = [
    ["dob", "Enter your date of birth."],
    ["addr1", "Enter your street address."],
    ["suburb", "Enter your suburb."],
    ["state", "Choose your state or territory."],
    ["postcode", "Enter your postcode."],
    ["mobile", "Enter your mobile number."],
    ["email", "Enter your email address."],
  ];
  for (const [name, msg] of need) if (!errors[name] && !text(raw[name])) errors[name] = [msg];

  // tax details
  const noTfn = raw.notfn === "on";
  const tfn = noTfn ? "" : tfnDigits(text(raw.tfn, 20));
  if (!noTfn) {
    if (!tfn) errors.tfn = ["Enter your tax file number, or tick the box if you don't have one yet."];
    else if (tfnCheck(tfn).s === "bad") errors.tfn = ["That isn't a valid tax file number. It has 9 digits: check each one."];
  }
  const resident = yesNo(raw.resident);
  const tft = yesNo(raw.tft);
  if (resident === null) errors.resident = ["Choose yes or no."];
  if (tft === null) errors.tft = ["Choose yes or no."];
  else if (tft && resident === false) errors.tft = ["A foreign resident can't claim the tax-free threshold. Choose No."];

  // superannuation
  const noFund = raw.nofund === "on";
  const fund = noFund ? "" : text(raw.fund, 80);
  const member = noFund ? "" : text(raw.member, 40);
  if (!noFund) {
    if (!fund) errors.fund = ["Enter your super fund's name, or tick the box if you don't have a fund yet."];
    if (!member) errors.member = ["Enter your member number. It is on your fund's statements."];
  }

  // bank details
  const bank = checkBank({ name: raw.bname, bsb: raw.bsb, account: raw.bacc });
  if (!bank.ok) Object.assign(errors, bank.fieldErrors);

  if (raw.agree !== "on") errors.agree = ["Tick the box to say your details are true and correct."];

  if (Object.keys(errors).length || !personal.ok || !bank.ok || resident === null || tft === null) return { ok: false, fieldErrors: errors };
  const p = personal.input;
  return {
    ok: true,
    answers: {
      on: today,
      personal: { ...p.personal, email: p.email },
      tfn,
      resident,
      tft,
      fund,
      member,
      bank: bank.bank,
    },
  };
}

/** What is wrong on one step only (the page checks a step before moving on). Empty when the step is fine. */
export function checkOnboardStep(step: OnboardStep, raw: Record<string, unknown>, today: string): Record<string, string[]> {
  const all = checkOnboard(raw, today);
  if (all.ok) return {};
  return Object.fromEntries(Object.entries(all.fieldErrors).filter(([name]) => ONBOARD_FIELDS[step].includes(name)));
}

/** The first step that has something wrong, for a refused send. */
export function stepOfErrors(fieldErrors: Record<string, string[]>): OnboardStep {
  return ONBOARD_STEPS.find((s) => ONBOARD_FIELDS[s.key].some((f) => fieldErrors[f]))?.key ?? "personal";
}

/** What they sent, tidied when a saved document is read back (it comes from a browser). Null when it isn't one. */
export function cleanAnswers(v: unknown): OnboardAnswers | null {
  if (!v || typeof v !== "object") return null;
  const a = v as Partial<OnboardAnswers>;
  const str = (x: unknown): string => (typeof x === "string" ? x : "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str(a.on))) return null;
  const from = (a.personal ?? {}) as Record<string, unknown>;
  const b = (a.bank ?? {}) as Partial<BankDetails>;
  return {
    on: str(a.on),
    personal: Object.fromEntries(ONBOARD_PERSONAL.map((f) => [f, text(from[f])])),
    tfn: tfnDigits(str(a.tfn)).slice(0, 9),
    resident: a.resident !== false,
    tft: a.tft === true,
    fund: text(a.fund, 80),
    member: text(a.member, 40),
    bank: { name: text(b.name, 60), bsb: digits(b.bsb).slice(0, 6), account: digits(b.account).slice(0, 10) },
  };
}

/** Keep what an invited person sent on their invite. Null when the invite isn't there or was already answered. */
export function submitOnboardInState(state: AppState, inviteId: string, answers: OnboardAnswers): Invite | null {
  const invite = state.invites?.find((v) => v.id === inviteId);
  if (!invite || invite.answers) return null;
  invite.answers = answers;
  return invite;
}

/** Put what they sent onto their new file: the TFN declaration, the super fund and the bank account. */
export function applyOnboardToEmployee(e: Employee, a: OnboardAnswers): void {
  e.tfn = a.tfn;
  e.resident = a.resident;
  e.tft = a.resident && a.tft;
  e.fund = a.fund;
  e.member = a.member;
  if (a.bank.account) e.bank = { ...a.bank };
}

/** What the firm sees of it on the Review page. The TFN and the account number are never shown whole. */
export interface OnboardSummary {
  on: string;
  /** "" when they don't have a TFN yet. */
  tfnMask: string;
  resident: boolean;
  tft: boolean;
  fund: string;
  member: string;
  bank: { name: string; bsb: string; account: string };
}

export function onboardSummaryOf(invite: Invite): OnboardSummary | null {
  const a = invite.answers;
  if (!a) return null;
  return {
    on: a.on,
    tfnMask: a.tfn ? maskTfn(a.tfn) : "",
    resident: a.resident,
    tft: a.resident && a.tft,
    fund: a.fund,
    member: a.member,
    bank: { name: a.bank.name, bsb: showBsb(a.bank.bsb), account: maskAccount(a.bank.account) },
  };
}
