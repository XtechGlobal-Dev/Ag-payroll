import type { AppState, BankDetails, Employee } from "./types";

/**
 * The bank account an employee is paid into (2026-12-09): given on their self-onboarding page, or typed on their
 * Bank accounts tab. Payroll keeps it on the employee's file; it makes no payments. Pure.
 */

const text = (v: unknown, max = 120): string => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const digits = (v: unknown): string => String(v ?? "").replace(/[\s-]/g, "");

/** Check a bank account: the account's name, a 6-digit BSB and an account number of 4 to 10 digits. */
export function checkBank(raw: { name?: unknown; bsb?: unknown; account?: unknown }, names = { name: "bname", bsb: "bsb", account: "bacc" }): { ok: true; bank: BankDetails } | { ok: false; fieldErrors: Record<string, string[]> } {
  const errors: Record<string, string[]> = {};
  const name = text(raw.name, 60);
  const bsb = digits(raw.bsb);
  const account = digits(raw.account);
  if (!name) errors[names.name] = ["Enter the name the account is in."];
  if (!bsb) errors[names.bsb] = ["Enter the BSB. It has 6 digits."];
  else if (!/^\d{6}$/.test(bsb)) errors[names.bsb] = ["A BSB has 6 digits, like 062-000."];
  if (!account) errors[names.account] = ["Enter the account number."];
  else if (!/^\d{4,10}$/.test(account)) errors[names.account] = ["An account number has 4 to 10 digits."];
  if (Object.keys(errors).length) return { ok: false, fieldErrors: errors };
  return { ok: true, bank: { name, bsb, account } };
}

/** A BSB as it is written: 062-000. */
export const showBsb = (bsb: string): string => (/^\d{6}$/.test(bsb) ? `${bsb.slice(0, 3)}-${bsb.slice(3)}` : bsb);
/** An account number with all but its last three digits hidden. */
export const maskAccount = (account: string): string => (account.length > 3 ? `••••${account.slice(-3)}` : "••••");

/** The bank account on an employee's file, for their Bank accounts tab; null when there is none. */
export function bankOf(e: Employee): { name: string; bsb: string; account: string } | null {
  return e.bank?.account ? { name: e.bank.name, bsb: showBsb(e.bank.bsb), account: maskAccount(e.bank.account) } : null;
}

/** Save a checked bank account onto an employee. Returns them, or null when the id isn't on file. */
export function setBankInState(state: AppState, id: string, bank: BankDetails | null): Employee | null {
  const e = state.emps.find((x) => x.id === id);
  if (!e) return null;
  if (bank) e.bank = { ...bank };
  else delete e.bank;
  return e;
}
