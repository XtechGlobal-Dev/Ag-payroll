import type { Invite } from "./invite";
import { maskAccount, showBsb } from "./bank";
import { AU_STATES, checkPersonal, GENDERS } from "./profile";
import { findFund, formatAbnDigits, isAbn } from "./super-funds";
import { maskTfn, tfnCheck, tfnDigits } from "./tfn";
import type { AppState, BankDetails, Employee, OnboardExtras } from "./types";

/**
 * Self-onboarding (user requests 2026-12-09): what an invited person fills in themselves on their own page
 * (`/onboard/…`, opened from the invite's secret link), and how it lands on their file. Pure.
 *
 * The flow copies Xero's employee onboarding, from the user's 77 captures (`.playwright-mcp/xero-onboarding`):
 * "Activate your account" (a password and phone number), an overview with the five items, then Personal
 * details, Tax details, Superannuation and Bank details, each saved on "Save and next", then a Review with Edit
 * on each part and Submit. Which question shows after which answer is `taxQuestions` and `superQuestions`: the
 * page draws from them and the server checks with them, so the two never disagree. What they send is kept on the
 * invite (`Invite.answers`) until the firm reviews it; "Add employee" there puts it on file
 * (`applyOnboardToEmployee`). They send once: after that the link only says thanks.
 */

export const ONBOARD_STEPS = ["personal", "tax", "super", "bank"] as const;
export type OnboardStep = (typeof ONBOARD_STEPS)[number];
export const isOnboardStep = (v: unknown): v is OnboardStep => (ONBOARD_STEPS as readonly string[]).includes(String(v));

/** Each step's heading, the line under it, what the overview says they'll need, and the note shown once it is saved. */
export const ONBOARD_STEP_INFO: Record<OnboardStep, { title: string; item: string; lead: string; need: string; saved: string }> = {
  personal: { title: "Personal details", item: "Personal details", lead: "Check your name and add your address and contact details.", need: "Your name, address and contact details", saved: "Personal details saved" },
  tax: { title: "Tax details", item: "Tax details", lead: "To ensure your pay is calculated correctly, we need to ask a few tax related questions.", need: "You'll need your Tax File Number", saved: "Tax details saved" },
  super: { title: "Superannuation details", item: "Superannuation", lead: "This section helps us make sure your super contributions are going where you want them to.", need: "You'll need your fund details and member number", saved: "Superannuation details saved" },
  bank: { title: "Bank details", item: "Bank details", lead: "Add your bank details for getting paid.", need: "You'll need your bank account details and BSB number", saved: "Bank details saved" },
};

/** The answers so far, kept on the invite as they go: every field as text, and the steps saved. */
export interface OnboardDraft {
  values: Record<string, string>;
  done: OnboardStep[];
}
export const EMPTY_DRAFT: OnboardDraft = { values: {}, done: [] };

/** "Activate your account": the password (scrypt hash, server/auth/tokens.ts) and the phone number they gave. */
export interface OnboardAccount {
  hash: string;
  phone: string;
  /** When they activated, ISO. */
  at: string;
  /** Wrong passwords in a row, and the lock they caused (ISO), on another browser's sign-in. */
  fails?: number;
  lockedUntil?: string;
}

type Errors = Record<string, string[]>;
export type StepCheck = { ok: true; values: Record<string, string> } | { ok: false; fieldErrors: Errors };

const text = (v: unknown, max = 120): string => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const answer = (v: unknown): string => String(v ?? "").trim();

/* ---------- Personal details ---------- */

/**
 * The personal details they give (the Personal details form's names; no job title or emergency contact, as in Xero).
 * `salutation` is the design's "Title" (Mr, Mrs…; optional). `phone` is no longer asked (the design has the mobile
 * only) but is kept for answers saved before 2026-12-10.
 */
export const ONBOARD_PERSONAL = ["salutation", "first", "middle", "last", "dob", "gender", "addr1", "addr2", "suburb", "state", "postcode", "mobile", "phone", "email"] as const;

/** The firm's form says "their"; here it is the person themselves. */
const toYou = (msg: string): string => msg.replace(/\btheir\b/g, "your");

function checkPersonalStep(raw: Record<string, unknown>, today: string): StepCheck {
  const checked = checkPersonal({ ...raw, title: "" }, today);
  const errors: Errors = checked.ok ? {} : Object.fromEntries(Object.entries(checked.fieldErrors).map(([k, v]) => [k, v.map(toYou)]));
  if (errors.first) errors.first = ["First name is required"];
  if (errors.last) errors.last = ["Last name is required"];
  if (errors.salutation) errors.salutation = ["Choose a title from the list"];
  for (const k of ["mobile", "email"]) if (errors[k]) errors[k] = errors[k].map((m) => m.replace(", or leave it blank.", "."));
  const need = (name: string, msg: string) => {
    if (!errors[name] && !text(raw[name])) errors[name] = [msg];
  };
  need("dob", "Date of birth is required");
  need("gender", "Gender is required");
  need("addr1", "Address is required");
  need("suburb", "Suburb is required");
  need("state", "State is required");
  need("postcode", "Postcode is required");
  need("mobile", "Mobile number is required");
  need("email", "Email is required");
  if (!checked.ok || Object.keys(errors).length) return { ok: false, fieldErrors: errors };
  const p = checked.input.personal;
  return {
    ok: true,
    values: { salutation: p.salutation, first: p.first, middle: p.middle, last: p.last, dob: p.dob, gender: p.gender, addr1: p.addr1, addr2: p.addr2, suburb: p.suburb, state: p.state, postcode: p.postcode, mobile: p.mobile, phone: p.phone, email: checked.input.email },
  };
}

/* ---------- Tax details ---------- */

export const TAX_FIELDS = ["hasTfn", "tfn", "noTfnReason", "resident", "shearing", "industry", "workType", "actorPay", "performances", "help", "tft", "extraTax", "extraAmount"] as const;
export type TaxField = (typeof TAX_FIELDS)[number];

export const NO_TFN_REASONS: readonly (readonly [string, string, string])[] = [
  ["waiting", "I am waiting to receive my TFN from the ATO", "Select this if you have recently applied for a new TFN or are waiting for the ATO to provide your existing one"],
  ["pension", "I receive a pension, benefit, or allowance", "Select this option if you will receive payments like an aged pension, disability support pension, or other government benefits"],
  ["declined", "I choose not to provide my TFN", "If you don't provide a TFN, you will be taxed at the highest marginal rate"],
];
export const WORK_TYPES: readonly (readonly [string, string])[] = [
  ["shearing", "My work will involve shearing or the production, cultivation or harvest of crops"],
  ["actor", "I will be paid as an actor, artist or entertainer"],
];
export const ACTOR_PAY: readonly (readonly [string, string])[] = [
  ["performance", "I'll be paid for each individual performance (e.g. per show, per gig, per event)"],
  ["promotional", "I'll be paid to perform in a promotional activity (e.g. an advertisement)"],
  ["neither", "Neither of these"],
];
export const PERFORMANCES: readonly (readonly [string, string])[] = [
  ["4plus", "I will be paid for 4 or more performances per week"],
  ["under4", "I will be paid for under 4 performances per week"],
];

/**
 * Which tax questions show, in order, for the answers so far (Xero's branching). A question that decides what comes
 * next (TFN, residency, the industry questions, how a performer is paid, additional tax) hides everything after it
 * until it is answered. With no TFN only the reason and residency are asked: tax is then taken at the no-TFN rate.
 *   - Resident, no special industry: study loan, tax-free threshold, additional tax.
 *   - Resident, shearing or crops: additional tax.
 *   - Resident performer: how they are paid; per performance asks how many a week (4 or more: tax-free
 *     threshold); "neither" asks the tax-free threshold; promotional asks nothing more; then additional tax.
 *   - Foreign resident: shearing or crops; if not, the study loan; then additional tax (never the threshold).
 */
export function taxQuestions(v: Record<string, string>): TaxField[] {
  const q: TaxField[] = ["hasTfn"];
  if (!v.hasTfn) return q;
  if (v.hasTfn === "no") return [...q, "noTfnReason", "resident"];
  q.push("tfn", "resident");
  if (!v.resident) return q;
  if (v.resident === "no") {
    q.push("shearing");
    if (!v.shearing) return q;
    if (v.shearing === "no") q.push("help");
  } else {
    q.push("industry");
    if (!v.industry) return q;
    if (v.industry === "no") q.push("help", "tft");
    else {
      q.push("workType");
      if (!v.workType) return q;
      if (v.workType === "actor") {
        q.push("actorPay");
        if (!v.actorPay) return q;
        if (v.actorPay === "performance") {
          q.push("performances");
          if (!v.performances) return q;
          if (v.performances === "4plus") q.push("tft");
        } else if (v.actorPay === "neither") q.push("tft");
      }
    }
  }
  q.push("extraTax");
  if (v.extraTax === "yes") q.push("extraAmount");
  return q;
}

/** Xero's message for a question left unanswered. */
const TAX_REQUIRED: Record<Exclude<TaxField, "tfn" | "extraAmount">, string> = {
  hasTfn: "Indicate if you can provide a TFN",
  noTfnReason: "Indicate why you're not providing your TFN",
  resident: "Indicate if you are an Australian resident for tax purposes",
  shearing: "Indicate if you work in these industries",
  industry: "Indicate if you work in these industries",
  workType: "Select the type of work you will be doing",
  actorPay: "Indicate how you'll be paid for this work",
  performances: "Indicate how many performances you'll be paid for per week",
  help: "Indicate if you have a HELP, SSL or TSL debt",
  tft: "Indicate if you would like to claim the tax-free threshold",
  extraTax: "Indicate if you would like additional tax withheld",
};
const YES_NO = ["yes", "no"];
const TAX_CHOICES: Partial<Record<TaxField, readonly string[]>> = {
  hasTfn: YES_NO,
  noTfnReason: NO_TFN_REASONS.map((r) => r[0]),
  resident: YES_NO,
  shearing: YES_NO,
  industry: YES_NO,
  workType: WORK_TYPES.map((r) => r[0]),
  actorPay: ACTOR_PAY.map((r) => r[0]),
  performances: PERFORMANCES.map((r) => r[0]),
  help: YES_NO,
  tft: YES_NO,
  extraTax: YES_NO,
};

/** A dollar amount: digits with at most 2 decimal places, not negative; "$" and commas allowed. Null when it isn't one. */
export function readDollars(raw: string): number | null {
  const s = raw.replace(/[$,\s]/g, "");
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(s)) return null;
  return Number(s);
}

/** The tax step. A TFN left blank keeps the one saved (`kept.tfn`): a saved TFN never goes back to the browser. */
function checkTaxStep(raw: Record<string, unknown>, kept: Record<string, string>): StepCheck {
  const v: Record<string, string> = Object.fromEntries(TAX_FIELDS.map((f) => [f, answer(raw[f])]));
  for (const [f, allowed] of Object.entries(TAX_CHOICES)) if (v[f] && !allowed!.includes(v[f])) v[f] = "";
  const errors: Errors = {};
  const out: Record<string, string> = {};
  for (const f of taxQuestions(v)) {
    if (f === "tfn") {
      const typed = v.tfn;
      const tfn = tfnDigits(typed) || (typed ? "" : kept.tfn || "");
      if (!typed && !kept.tfn) errors.tfn = ["Tax file number is required"];
      else if (/[^\d\s-]/.test(typed) || tfnCheck(tfn).s !== "ok") errors.tfn = ["Enter a valid tax file number"];
      else out.tfn = tfn;
    } else if (f === "extraAmount") {
      const amount = readDollars(v.extraAmount);
      if (!v.extraAmount) errors.extraAmount = ["Indicate the amount you'd like withheld per payslip"];
      else if (amount === null) errors.extraAmount = ["Enter a valid dollar amount (up to 2 decimal places)"];
      else out.extraAmount = amount.toFixed(2);
    } else if (!v[f]) errors[f] = [TAX_REQUIRED[f]];
    else out[f] = v[f];
  }
  if (Object.keys(errors).length) return { ok: false, fieldErrors: errors };
  // every tax field is written, so an answer to a question no longer asked is cleared
  return { ok: true, values: Object.fromEntries(TAX_FIELDS.map((f) => [f, out[f] ?? ""])) };
}

/* ---------- Superannuation ---------- */

export const SUPER_FIELDS = ["hasFund", "fundType", "smsf", "fundUsi", "member", "smsfName", "smsfAbn", "smsfEsa", "smsfMember", "smsfAccName", "smsfBsb", "smsfAccount"] as const;
export type SuperField = (typeof SUPER_FIELDS)[number];

/**
 * Which super questions show (Xero's branching). No existing fund, or the employer's default fund: nothing more to
 * give (the page explains stapled and default funds). Their own fund: is it self-managed? No: a search of the fund
 * list and a member number. Yes: its name, ABN, electronic service address, member number and bank account.
 */
export function superQuestions(v: Record<string, string>): SuperField[] {
  const q: SuperField[] = ["hasFund"];
  if (v.hasFund !== "yes") return q;
  q.push("fundType");
  if (v.fundType !== "nominate") return q;
  q.push("smsf");
  if (!v.smsf) return q;
  if (v.smsf === "no") q.push("fundUsi", "member");
  else q.push("smsfName", "smsfAbn", "smsfEsa", "smsfMember", "smsfAccName", "smsfBsb", "smsfAccount");
  return q;
}

/** How the super step ended: no fund given (the employer's default), a listed fund, or a self-managed fund. */
export type SuperKind = "default" | "apra" | "smsf";
export function superKind(v: Record<string, string>): SuperKind {
  if (v.hasFund === "yes" && v.fundType === "nominate") return v.smsf === "yes" ? "smsf" : "apra";
  return "default";
}

const ACCOUNT_NAME = /^[A-Za-z0-9 &'.,/-]+$/;

/** An account's name, BSB and number, with Xero's rules and messages. `kept` holds a saved number (blank keeps it). */
function checkBankFields(v: Record<string, string>, names: { name: string; bsb: string; account: string }, kept: Record<string, string>, errors: Errors, out: Record<string, string>) {
  const name = text(v[names.name], 60);
  const bsbTyped = text(v[names.bsb], 12);
  const bsb = bsbTyped.replace(/[\s-]/g, "");
  const typed = text(v[names.account], 20);
  const account = typed ? typed.replace(/[\s-]/g, "") : kept[names.account] || "";
  if (!name) errors[names.name] = ["Account name is required"];
  else if (name.length >= 32) errors[names.name] = ["Account name must be less than 32 characters"];
  else if (!ACCOUNT_NAME.test(name)) errors[names.name] = ["Account name can only use letters, numbers, spaces and - ' & . , /"];
  else out[names.name] = name;
  if (!bsbTyped) errors[names.bsb] = ["BSB number is required"];
  else if (!/^\d{6}$/.test(bsb)) errors[names.bsb] = ["BSB number must be 6 digits"];
  else out[names.bsb] = bsb;
  if (!account) errors[names.account] = ["Bank account number is required"];
  else if (!/^\d{1,9}$/.test(account)) errors[names.account] = ["Bank account number must be up to 9 digits"];
  else out[names.account] = account;
}

function checkSuperStep(raw: Record<string, unknown>, kept: Record<string, string>): StepCheck {
  const v: Record<string, string> = Object.fromEntries(SUPER_FIELDS.map((f) => [f, answer(raw[f])]));
  const errors: Errors = {};
  const out: Record<string, string> = {};
  const shown = superQuestions(v);
  const member = (f: "member" | "smsfMember", required: boolean) => {
    const m = text(v[f], 40);
    if (!m) {
      if (required) errors[f] = ["Member number is required"];
    } else if (m.length > 20) errors[f] = ["Member number can't exceed 20 characters"];
    else if (!/^[A-Za-z0-9/-]+$/.test(m)) errors[f] = ["Member number can only use letters and numbers"];
    else out[f] = m;
  };
  for (const f of shown) {
    if (f === "hasFund") {
      if (!YES_NO.includes(v.hasFund)) errors.hasFund = ["Indicate if you have an existing super fund"];
      else out.hasFund = v.hasFund;
    } else if (f === "fundType") {
      if (v.fundType !== "nominate" && v.fundType !== "default") errors.fundType = ["Select a fund type"];
      else out.fundType = v.fundType;
    } else if (f === "smsf") {
      if (!YES_NO.includes(v.smsf)) errors.smsf = ["Indicate if you are nominating a self-managed super fund"];
      else out.smsf = v.smsf;
    } else if (f === "fundUsi") {
      if (!findFund(v.fundUsi)) errors.fundUsi = ["Fund is required"];
      else out.fundUsi = v.fundUsi;
    } else if (f === "member") member("member", true);
    else if (f === "smsfMember") member("smsfMember", false);
    else if (f === "smsfName") {
      const n = text(v.smsfName, 100);
      if (!n) errors.smsfName = ["Fund name is required"];
      else out.smsfName = n;
    } else if (f === "smsfAbn") {
      const abn = v.smsfAbn.replace(/\s/g, "");
      if (!abn) errors.smsfAbn = ["Fund ABN is required"];
      else if (!isAbn(abn)) errors.smsfAbn = ["Enter a valid Fund ABN"];
      else out.smsfAbn = abn;
    } else if (f === "smsfEsa") {
      const esa = text(v.smsfEsa, 40);
      if (!esa) errors.smsfEsa = ["Electronic service address is required"];
      else if (!/^[A-Za-z0-9]+$/.test(esa)) errors.smsfEsa = ["Electronic service address must contain only alphanumeric characters"];
      else out.smsfEsa = esa;
    }
  }
  if (shown.includes("smsfAccName")) checkBankFields(v, { name: "smsfAccName", bsb: "smsfBsb", account: "smsfAccount" }, kept, errors, out);
  if (Object.keys(errors).length) return { ok: false, fieldErrors: errors };
  return { ok: true, values: Object.fromEntries(SUPER_FIELDS.map((f) => [f, out[f] ?? ""])) };
}

/* ---------- Bank details ---------- */

export const BANK_FIELDS = ["bankName", "bsb", "account"] as const;

function checkBankStep(raw: Record<string, unknown>): StepCheck {
  const v: Record<string, string> = Object.fromEntries(BANK_FIELDS.map((f) => [f, answer(raw[f])]));
  const errors: Errors = {};
  const out: Record<string, string> = {};
  // their own account number is shown in its box (it goes back to the browser whole), so a cleared box is an empty one
  checkBankFields(v, { name: "bankName", bsb: "bsb", account: "account" }, {}, errors, out);
  if (Object.keys(errors).length) return { ok: false, fieldErrors: errors };
  return { ok: true, values: out };
}

/* ---------- The steps together ---------- */

export const STEP_FIELDS: Record<OnboardStep, readonly string[]> = { personal: ONBOARD_PERSONAL, tax: TAX_FIELDS, super: SUPER_FIELDS, bank: BANK_FIELDS };

/** Check one step. `kept` is what the invite already holds (a TFN or account number left blank keeps the saved one). */
export function checkOnboardStep(step: OnboardStep, raw: Record<string, unknown>, today: string, kept: Record<string, string> = {}): StepCheck {
  if (step === "personal") return checkPersonalStep(raw, today);
  if (step === "tax") return checkTaxStep(raw, kept);
  if (step === "super") return checkSuperStep(raw, kept);
  return checkBankStep(raw);
}

/** A draft with one more step saved. */
export function withStep(draft: OnboardDraft, step: OnboardStep, values: Record<string, string>): OnboardDraft {
  return { values: { ...draft.values, ...values }, done: ONBOARD_STEPS.filter((s) => s === step || draft.done.includes(s)) };
}

/**
 * Values that may go back to the browser: the TFN and a self-managed fund's account number cut to their last three
 * digits (`…End`). Their own bank account number goes back whole (user decision 2026-12-10: the Review shows it,
 * "don't hide it"); it only ever goes to a browser that has their password session.
 */
const SECRET_FIELDS = ["tfn", "smsfAccount"] as const;
export function publicValues(values: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = { ...values };
  for (const f of SECRET_FIELDS) {
    const v = out[f] ?? "";
    delete out[f];
    if (v) out[`${f}End`] = v.slice(-3);
  }
  return out;
}

/** What an invited person sent. */
export interface OnboardAnswers {
  /** The day they sent it, yyyy-mm-dd. */
  on: string;
  /** Their personal details, by the Personal details form's field names (`ONBOARD_PERSONAL`). */
  personal: Record<string, string>;
  /** 9 digits, or "" when they didn't give one. */
  tfn: string;
  /** Why there is no TFN: "waiting", "pension" or "declined"; absent with a TFN. */
  noTfnReason?: string;
  /** Australian resident for tax purposes. */
  resident: boolean;
  /** They claim the tax-free threshold from this employer (false when the question wasn't asked). */
  tft: boolean;
  /** A HELP, SSL or TSL debt (false when the question wasn't asked). */
  help?: boolean;
  /** The ATO's special schedules (shearing or crops; performers), which Payroll's tax figures don't use yet. */
  work?: "shearing" | "actor";
  actorPay?: string;
  performances?: string;
  /** Dollars to withhold from each pay on top of the tax; absent or 0 for none. */
  extraTax?: number;
  /** "" when they use the employer's default fund. */
  fund: string;
  /**
   * They said they have no existing super fund (the Review's "Next steps" then suggests a stapled fund check).
   * Absent when they have one, whichever fund they chose, and on answers sent before 2026-12-10.
   */
  noFund?: true;
  member: string;
  /** A listed fund's ABN and USI, or a self-managed fund's ABN, electronic service address and bank account. */
  fundAbn?: string;
  fundUsi?: string;
  smsf?: { esa: string; bank: BankDetails };
  bank: BankDetails;
}

/**
 * Before "Submit": every step must be saved, and each is checked again from what was saved; the first that fails
 * is named. The answers are what is kept on the invite.
 */
export function checkOnboardAll(draft: OnboardDraft, today: string): { ok: true; answers: OnboardAnswers } | { ok: false; step: OnboardStep; fieldErrors: Errors } {
  let v: Record<string, string> = {};
  for (const step of ONBOARD_STEPS) {
    if (!draft.done.includes(step)) return { ok: false, step, fieldErrors: {} };
    const c = checkOnboardStep(step, draft.values, today, draft.values);
    if (!c.ok) return { ok: false, step, fieldErrors: c.fieldErrors };
    v = { ...v, ...c.values };
  }
  const shown = taxQuestions(v);
  const kind = superKind(v);
  const fund = findFund(v.fundUsi ?? "");
  const answers: OnboardAnswers = {
    on: today,
    personal: Object.fromEntries(ONBOARD_PERSONAL.map((f) => [f, v[f] ?? ""])),
    tfn: v.hasTfn === "yes" ? v.tfn : "",
    resident: v.resident === "yes",
    tft: shown.includes("tft") && v.tft === "yes",
    fund: kind === "apra" ? (fund?.name ?? "") : kind === "smsf" ? v.smsfName : "",
    member: kind === "apra" ? v.member : kind === "smsf" ? v.smsfMember : "",
    bank: { name: v.bankName, bsb: v.bsb, account: v.account },
  };
  if (v.hasTfn === "no") answers.noTfnReason = v.noTfnReason;
  if (v.hasFund === "no") answers.noFund = true;
  if (shown.includes("help")) answers.help = v.help === "yes";
  if (shown.includes("workType")) answers.work = v.workType === "actor" ? "actor" : "shearing";
  else if (v.shearing === "yes") answers.work = "shearing";
  if (shown.includes("actorPay")) answers.actorPay = v.actorPay;
  if (shown.includes("performances")) answers.performances = v.performances;
  if (shown.includes("extraAmount")) answers.extraTax = Number(v.extraAmount) || 0;
  if (kind === "apra" && fund) {
    answers.fundAbn = fund.abn;
    answers.fundUsi = fund.usi;
  }
  if (kind === "smsf") {
    answers.fundAbn = v.smsfAbn;
    answers.smsf = { esa: v.smsfEsa, bank: { name: v.smsfAccName, bsb: v.smsfBsb, account: v.smsfAccount } };
  }
  return { ok: true, answers };
}

/* ---------- The review ---------- */

export interface ReviewSection {
  group: string;
  title: string;
  step: OnboardStep;
  rows: [string, string][];
}

const yesNo = (v: string | undefined) => (v === "yes" ? "Yes" : v === "no" ? "No" : "");
const labelOf = (list: readonly (readonly string[])[], v: string | undefined) => list.find((r) => r[0] === v)?.[1] ?? "";
const longDate = (s: string | undefined) =>
  s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(`${s}T00:00:00Z`).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "";
/** "I'll be paid for each individual performance (…)" → "Each individual performance (…)". */
const paidFor = (v: string | undefined) => labelOf(ACTOR_PAY, v).replace(/^I'll be paid (for |to )?/, "").replace(/^\w/, (c) => c.toUpperCase());

/** The Review screen's parts, in Xero's order and groups, from the browser's values (the TFN and a fund's account number as `…End`; their own account number whole). */
export function reviewSections(v: Record<string, string>): ReviewSection[] {
  const shown = taxQuestions(v);
  const tax: [string, string][] = [];
  if (v.hasTfn === "yes") tax.push(["Tax file number", v.tfnEnd ? `••• ••• ${v.tfnEnd}` : ""]);
  else tax.push(["Tax file number", "Not provided"], ["Reason", labelOf(NO_TFN_REASONS, v.noTfnReason)]);
  tax.push(["Australian resident for tax purposes", yesNo(v.resident)]);
  if (shown.includes("shearing")) tax.push(["Shearing or crop work", yesNo(v.shearing)]);
  if (shown.includes("industry")) tax.push(["Horticulture or arts and entertainment", yesNo(v.industry)]);
  if (shown.includes("workType")) tax.push(["Type of work", v.workType === "actor" ? "Actor, artist or entertainer" : "Shearing or crop work"]);
  if (shown.includes("actorPay")) tax.push(["Paid for", paidFor(v.actorPay)]);
  if (shown.includes("performances")) tax.push(["Performances per week", v.performances === "4plus" ? "4 or more" : "Under 4"]);
  if (shown.includes("help")) tax.push(["Student loan", yesNo(v.help)]);
  if (shown.includes("tft")) tax.push(["Claim the tax free threshold", yesNo(v.tft)]);
  if (shown.includes("extraTax")) tax.push(["Additional tax withheld", v.extraTax === "yes" ? `$${v.extraAmount} per payslip` : "No"]);

  const kind = superKind(v);
  const fund = findFund(v.fundUsi ?? "");
  const sup: [string, string][] =
    kind === "default"
      ? [
          ["Existing super fund", yesNo(v.hasFund)],
          ["Fund", "Employer's default fund"],
        ]
      : kind === "apra"
        ? [
            ["Self managed fund", "No"],
            ["Fund name", fund?.name ?? ""],
            ["Australian Business Number", formatAbnDigits(fund?.abn ?? "")],
            ["Unique Superannuation Identifier", fund?.usi ?? ""],
            ["Member number", v.member ?? ""],
          ]
        : [
            ["Self managed fund", "Yes"],
            ["Fund name", v.smsfName ?? ""],
            ["Fund ABN", formatAbnDigits(v.smsfAbn ?? "")],
            ["Electronic service address", v.smsfEsa ?? ""],
            ["Member number", v.smsfMember ?? ""],
            ["Fund account name", v.smsfAccName ?? ""],
            ["Fund BSB number", showBsb(v.smsfBsb ?? "")],
            ["Fund account number", v.smsfAccountEnd ? `••••• ${v.smsfAccountEnd}` : ""],
          ];

  return [
    {
      group: "Personal information",
      title: "Basic information",
      step: "personal",
      rows: [
        ["Name", [v.salutation, v.first, v.middle, v.last].filter(Boolean).join(" ")],
        ["Date of birth", longDate(v.dob)],
        ["Gender", GENDERS.find((g) => g.code === v.gender)?.label ?? ""],
      ],
    },
    {
      group: "Personal information",
      title: "Address",
      step: "personal",
      rows: [
        ["Address", v.addr1 ?? ""],
        ["Address line 2", v.addr2 ?? ""],
        ["Suburb", v.suburb ?? ""],
        ["State", (AU_STATES as readonly string[]).includes(v.state ?? "") ? v.state : ""],
        ["Postcode", v.postcode ?? ""],
      ],
    },
    {
      group: "Personal information",
      title: "Contact information",
      step: "personal",
      rows: [
        ["Mobile number", v.mobile ?? ""],
        ...(v.phone ? [["Phone number", v.phone] as [string, string]] : []),
        ["Email", v.email ?? ""],
      ],
    },
    { group: "Tax information", title: "Tax details", step: "tax", rows: tax },
    { group: "Superannuation", title: "Superannuation details", step: "super", rows: sup },
    {
      group: "Bank information",
      title: "Bank details",
      step: "bank",
      rows: [
        ["Account name", v.bankName ?? ""],
        ["BSB number", showBsb(v.bsb ?? "")],
        ["Bank account number", v.account ?? ""],
      ],
    },
  ];
}

/* ---------- The link's first screen ---------- */

export const PASSWORD_RULE = "Your password needs to contain at least 8 characters, including one or more numbers";
/** Wrong passwords in a row before the link locks, and for how long. */
export const SIGNIN_TRIES = 5;
export const SIGNIN_LOCK_MINUTES = 15;

export type ActivationCheck = { ok: true; password: string; phone: string } | { ok: false; fieldErrors: Errors };

/** A password someone chooses for their own link: 8 characters with a number. */
export function checkPassword(raw: unknown): { ok: true; password: string } | { ok: false; fieldErrors: Errors } {
  const password = String(raw ?? "");
  const why = !password ? "Password is required" : password.length < 8 || !/\d/.test(password) ? "Your password needs at least 8 characters, including one or more numbers" : password.length > 200 ? "Use 200 characters or fewer" : "";
  return why ? { ok: false, fieldErrors: { password: [why] } } : { ok: true, password };
}

/** "Activate your account": a password (8 characters with a number), a phone number and the terms tick (`agree` = "on"). */
export function checkActivation(raw: Record<string, unknown>): ActivationCheck {
  const errors: Errors = {};
  const password = String(raw.password ?? "");
  const phone = text(raw.phone, 30);
  const digits = phone.replace(/\D/g, "").length;
  if (!password) errors.password = ["Password is required"];
  else if (password.length < 8 || !/\d/.test(password)) errors.password = ["Your password needs at least 8 characters, including one or more numbers"];
  else if (password.length > 200) errors.password = ["Use 200 characters or fewer"];
  if (!phone) errors.phone = ["Phone number is required"];
  else if (!/^\+?[\d\s()-]+$/.test(phone) || digits < 6 || digits > 15) errors.phone = ["Enter a phone number with 6 to 15 digits"];
  if (raw.agree !== "on") errors.agree = ["Agree to the Terms of Use and Privacy Notice to continue"];
  if (Object.keys(errors).length) return { ok: false, fieldErrors: errors };
  return { ok: true, password, phone };
}

/* ---------- On the business's document ---------- */

const str = (x: unknown): string => (typeof x === "string" ? x : "");
const digitsOnly = (v: unknown): string => str(v).replace(/[\s-]/g, "");
const cleanBank = (b: unknown): BankDetails => {
  const x = (b ?? {}) as Partial<BankDetails>;
  return { name: text(x.name, 60), bsb: digitsOnly(x.bsb).slice(0, 6), account: digitsOnly(x.account).slice(0, 10) };
};

/** What they sent, tidied when a saved document is read back. Null when it isn't one. */
export function cleanAnswers(v: unknown): OnboardAnswers | null {
  if (!v || typeof v !== "object") return null;
  const a = v as Partial<OnboardAnswers>;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str(a.on))) return null;
  const from = (a.personal ?? {}) as Record<string, unknown>;
  const out: OnboardAnswers = {
    on: str(a.on),
    personal: Object.fromEntries(ONBOARD_PERSONAL.map((f) => [f, text(from[f])])),
    tfn: tfnDigits(str(a.tfn)).slice(0, 9),
    resident: a.resident !== false,
    tft: a.tft === true,
    fund: text(a.fund, 100),
    member: text(a.member, 40),
    bank: cleanBank(a.bank),
  };
  if (NO_TFN_REASONS.some((r) => r[0] === a.noTfnReason)) out.noTfnReason = a.noTfnReason;
  if (a.noFund === true && !out.fund) out.noFund = true;
  if (typeof a.help === "boolean") out.help = a.help;
  if (a.work === "shearing" || a.work === "actor") out.work = a.work;
  if (ACTOR_PAY.some((r) => r[0] === a.actorPay)) out.actorPay = a.actorPay;
  if (PERFORMANCES.some((r) => r[0] === a.performances)) out.performances = a.performances;
  if (typeof a.extraTax === "number" && a.extraTax > 0 && a.extraTax < 1e7) out.extraTax = Math.round(a.extraTax * 100) / 100;
  if (/^\d{11}$/.test(str(a.fundAbn))) out.fundAbn = str(a.fundAbn);
  if (str(a.fundUsi)) out.fundUsi = text(a.fundUsi, 20);
  if (a.smsf && typeof a.smsf === "object") out.smsf = { esa: text(a.smsf.esa, 40), bank: cleanBank(a.smsf.bank) };
  return out;
}

/** The answers so far, tidied when a saved document is read back. */
export function cleanDraft(v: unknown): OnboardDraft | null {
  if (!v || typeof v !== "object") return null;
  const d = v as { values?: unknown; done?: unknown };
  const values: Record<string, string> = {};
  if (d.values && typeof d.values === "object") for (const [k, x] of Object.entries(d.values)) if (typeof x === "string" && k.length < 30) values[k] = x.slice(0, 200);
  const done = Array.isArray(d.done) ? ONBOARD_STEPS.filter((s) => (d.done as unknown[]).includes(s)) : [];
  return { values, done };
}

/** The account set on "Activate your account", tidied when a saved document is read back. */
export function cleanAccount(v: unknown): OnboardAccount | null {
  if (!v || typeof v !== "object") return null;
  const a = v as Partial<OnboardAccount>;
  if (!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(str(a.hash))) return null;
  const out: OnboardAccount = { hash: str(a.hash), phone: text(a.phone, 30), at: str(a.at) };
  if (typeof a.fails === "number" && a.fails > 0) out.fails = Math.min(a.fails, 99);
  if (str(a.lockedUntil)) out.lockedUntil = str(a.lockedUntil);
  return out;
}

/** "Activate your account": keep the account on the invite. Null when it is gone, already sent, or already activated. */
export function activateInState(state: AppState, inviteId: string, account: OnboardAccount): Invite | null {
  const invite = state.invites?.find((v) => v.id === inviteId);
  if (!invite || invite.answers || invite.account) return null;
  invite.account = account;
  return invite;
}

/** Keep a saved step's answers on the invite. Null when it is gone or already sent. */
export function saveDraftInState(state: AppState, inviteId: string, draft: OnboardDraft): Invite | null {
  const invite = state.invites?.find((v) => v.id === inviteId);
  if (!invite || invite.answers) return null;
  invite.draft = draft;
  return invite;
}

/**
 * Keep what an invited person sent on their invite. Their draft and account go: the link only says thanks after
 * this. Null when the invite isn't there or was already answered.
 */
export function submitOnboardInState(state: AppState, inviteId: string, answers: OnboardAnswers): Invite | null {
  const invite = state.invites?.find((v) => v.id === inviteId);
  if (!invite || invite.answers) return null;
  invite.answers = answers;
  delete invite.draft;
  delete invite.account;
  return invite;
}

/** The labels of what Payroll's tax figures don't use yet, for the firm (Review page, the employee's Taxes tab). */
export function extrasOf(a: OnboardAnswers): OnboardExtras {
  const out: OnboardExtras = {};
  if (a.noTfnReason) out.noTfnReason = labelOf(NO_TFN_REASONS, a.noTfnReason);
  if (a.work) out.work = a.work === "actor" ? "Actor, artist or entertainer" : "Shearing or production, cultivation or harvest of crops";
  if (a.actorPay) out.actorPay = paidFor(a.actorPay);
  if (a.performances) out.performances = a.performances === "4plus" ? "4 or more a week" : "Under 4 a week";
  if (a.extraTax) out.extraTax = a.extraTax;
  if (a.fundUsi) out.fundUsi = a.fundUsi;
  if (a.fundAbn) out.fundAbn = a.fundAbn;
  if (a.smsf) out.smsf = { esa: a.smsf.esa, bank: { ...a.smsf.bank } };
  return out;
}

/** Put what they sent onto their new file: the TFN declaration, the super fund, the bank account and the rest. */
export function applyOnboardToEmployee(e: Employee, a: OnboardAnswers): void {
  e.tfn = a.tfn;
  e.resident = a.resident;
  e.tft = a.resident && a.tft;
  e.help = a.help === true;
  e.fund = a.fund;
  e.member = a.member;
  if (a.bank.account) e.bank = { ...a.bank };
  const extras = extrasOf(a);
  if (Object.keys(extras).length) e.onboarded = extras;
}

/** What the firm sees of it on the Review page. The TFN and account numbers are never shown whole. */
export interface OnboardSummary {
  on: string;
  /** "" when they didn't give a TFN. */
  tfnMask: string;
  resident: boolean;
  tft: boolean;
  fund: string;
  member: string;
  bank: { name: string; bsb: string; account: string };
  /** Everything else they answered, as label and value (why no TFN, a study loan, special schedules, extra tax, fund ABN and USI…). */
  more: [string, string][];
}

/** The extra answers as label and value, account numbers masked (the Review page and the employee's Taxes tab). */
export function extraLines(x: OnboardExtras & { help?: boolean }): [string, string][] {
  const out: [string, string][] = [];
  if (x.noTfnReason) out.push(["Why no TFN", x.noTfnReason]);
  if (typeof x.help === "boolean") out.push(["Study or training loan", x.help ? "Yes" : "No"]);
  if (x.work) out.push(["Special tax schedule", x.work]);
  if (x.actorPay) out.push(["Paid for", x.actorPay]);
  if (x.performances) out.push(["Performances", x.performances]);
  if (x.extraTax) out.push(["Additional tax withheld", `$${x.extraTax.toFixed(2)} per payslip`]);
  if (x.fundAbn) out.push(["Fund ABN", formatAbnDigits(x.fundAbn)]);
  if (x.fundUsi) out.push(["Fund USI", x.fundUsi]);
  if (x.smsf) {
    out.push(["SMSF electronic service address", x.smsf.esa]);
    out.push(["SMSF bank account", `${x.smsf.bank.name}, BSB ${showBsb(x.smsf.bank.bsb)}, ${maskAccount(x.smsf.bank.account)}`]);
  }
  return out;
}

/** One card of the firm's Review of what an invited person sent: its name and its rows (label, value; "" = not given). */
export interface FirmReviewCard {
  title: string;
  rows: [string, string][];
  /** Said in place of the rows when the invited person was never asked for them (the emergency contact). */
  none?: string;
}

/**
 * The firm's Review of what an invited person sent (user request 2026-12-10, from Xero's "Review employee
 * onboarding details"): Personal, Tax, Superannuation and Bank information, each a list of cards, with Xero's
 * labels. The TFN and the account numbers are masked, as everywhere on the firm's pages. `super` says which
 * super choice they made, for the "Next steps" box. Null until their details have arrived.
 */
export interface FirmReview {
  first: string;
  name: string;
  /** The day they sent it, yyyy-mm-dd. */
  on: string;
  groups: { kind: "personal" | "tax" | "super" | "bank"; title: string; cards: FirmReviewCard[] }[];
  super: "existing" | "smsf" | "default";
  /** With `super` "default": they said they have no existing fund (not that they chose the employer's default). */
  noFund: boolean;
  hasTfn: boolean;
  /** Why there is no TFN, for "Next steps": "waiting", "pension" or "declined"; "" with a TFN (or no reason kept). */
  noTfn: string;
}

export function firmReviewOf(invite: Invite): FirmReview | null {
  const a = invite.answers;
  if (!a) return null;
  const p = a.personal;
  const extras = extrasOf(a);

  const tax: [string, string][] = [["Tax file number", a.tfn ? maskTfn(a.tfn) : "Not provided"]];
  if (!a.tfn && extras.noTfnReason) tax.push(["TFN exemption", extras.noTfnReason]);
  tax.push(["Residency status for tax purposes", a.resident ? "Australian resident" : "Foreign resident"]);
  tax.push(["Tax scale type", extras.work ?? "Regular"]);
  if (extras.actorPay) tax.push(["Paid for", extras.actorPay]);
  if (extras.performances) tax.push(["Performances", extras.performances]);
  if (typeof a.help === "boolean") tax.push(["Study training and support loans", a.help ? "Yes" : "No"]);
  tax.push(["Tax-free threshold", a.resident && a.tft ? "Yes" : "No"]);
  tax.push(["Increase amount of tax withheld each pay period", a.extraTax ? `$${a.extraTax.toFixed(2)}` : "No"]);

  const kind = a.smsf ? "smsf" : a.fund ? "existing" : "default";
  const sup: [string, string][] =
    kind === "default"
      ? [["Fund name", "Your default fund (they didn't nominate one)"]]
      : kind === "existing"
        ? [
            ["Fund name", a.fund],
            ["Australian Business Number", formatAbnDigits(a.fundAbn ?? "")],
            ["Unique Superannuation Identifier", a.fundUsi ?? ""],
            ["Member number", a.member],
          ]
        : [
            ["Fund name", a.fund],
            ["Australian Business Number", formatAbnDigits(a.fundAbn ?? "")],
            ["Electronic service address", a.smsf?.esa ?? ""],
            ["Member number", a.member],
            ["Fund account name", a.smsf?.bank.name ?? ""],
            ["Fund bank account number", a.smsf?.bank.account ? maskAccount(a.smsf.bank.account) : ""],
            ["Fund BSB number", showBsb(a.smsf?.bank.bsb ?? "")],
          ];

  const first = p.first || invite.first;
  return {
    first,
    name: [p.first, p.last].filter(Boolean).join(" ") || `${invite.first} ${invite.last}`.trim(),
    on: a.on,
    super: kind,
    noFund: kind === "default" && a.noFund === true,
    hasTfn: !!a.tfn,
    noTfn: a.tfn ? "" : (NO_TFN_REASONS.find((r) => r[0] === a.noTfnReason)?.[0] ?? ""),
    groups: [
      {
        kind: "personal",
        title: "Personal information",
        cards: [
          {
            title: "Basic information",
            rows: [
              ["Name", [p.salutation, p.first, p.middle, p.last].filter(Boolean).join(" ")],
              ["Date of birth", longDate(p.dob)],
              ["Gender", GENDERS.find((g) => g.code === p.gender)?.label ?? ""],
            ],
          },
          {
            title: "Address",
            rows: [
              ["Address line 1", p.addr1 ?? ""],
              ["Address line 2", p.addr2 ?? ""],
              ["Suburb", p.suburb ?? ""],
              ["State", p.state ?? ""],
              ["Postcode", p.postcode ?? ""],
            ],
          },
          {
            title: "Contact details",
            rows: [
              ["Mobile number", p.mobile ?? ""],
              ["Phone number", p.phone ?? ""],
              ["Email", p.email || invite.email],
            ],
          },
          // their own page doesn't ask for one, so these stay empty until the firm adds it on their file
          {
            title: "Emergency contact",
            none: `${first} didn't add an emergency contact.`,
            rows: [
              ["Name", ""],
              ["Relationship", ""],
              ["Phone number", ""],
              ["Email", ""],
            ],
          },
        ],
      },
      { kind: "tax", title: "Tax information", cards: [{ title: "Tax details", rows: tax }] },
      { kind: "super", title: "Superannuation", cards: [{ title: "Superannuation details", rows: sup }] },
      {
        kind: "bank",
        title: "Bank information",
        cards: [
          {
            title: "Bank details",
            rows: [
              ["Account name", a.bank.name],
              ["Bank account number", a.bank.account ? maskAccount(a.bank.account) : ""],
              ["BSB number", showBsb(a.bank.bsb)],
            ],
          },
        ],
      },
    ],
  };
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
    more: extraLines({ ...extrasOf(a), help: a.help }),
  };
}
