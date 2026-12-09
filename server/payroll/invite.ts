/**
 * "Invite to self-onboard" (Employees page, Onboarding tab): the invite form's lists and checks. Pure.
 *
 * Nothing here sends or stores an invite: Payroll has no self-onboarding portal and no email provider yet, so the
 * form is checked and the person is told the invite was not sent (`sendInviteAction`).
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
  else if (!isDay(due)) errors.due = ["Enter a date, day first, like 24-12-2026."];
  else if (due < today) errors.due = ["Choose today or a later date."];
  if (contact.email && !EMAIL.test(contact.email)) errors.cemail = ["Enter an email address like name@example.com, or leave it blank."];
  if (contact.phone && (!/^\+?[\d\s()-]+$/.test(contact.phone) || contact.phone.replace(/\D/g, "").length < 6 || contact.phone.replace(/\D/g, "").length > 15))
    errors.cphone = ["Enter a phone number with 6 to 15 digits, or leave it blank."];

  if (Object.keys(errors).length) return { ok: false, fieldErrors: errors };
  return { ok: true, input: { payee, income, first, last, email, due, contact } };
}
