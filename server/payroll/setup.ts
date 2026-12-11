/**
 * Getting a business ready for its first pay run (2026-12-11, from Xero's checklist on its Payroll overview): five
 * steps, each done or with what it still needs. Pure: it only reads what is on file.
 */
import { calendarsOf } from "./calendars";
import { dayMonthYear } from "./overview";
import { orgSettingsOf, ORG_ACCOUNTS } from "./pay-settings";
import { stpPayerOf } from "./stp-file";
import { todoOf } from "./roster";
import type { AppState, OrgAccount } from "./types";

export type SetupKey = "org" | "accounts" | "freq" | "employees" | "stp";
export interface SetupStep {
  key: SetupKey;
  title: string;
  about: string;
  done: boolean;
  /** What is on file, or what is still needed; "" for nothing to say. */
  note: string;
}
export interface Setup {
  steps: SetupStep[];
  done: number;
  /** Every step is done. */
  ready: boolean;
  /** It has paid someone already. */
  started: boolean;
}

/** The accounts a pay run's journal uses; the bank account isn't one of them. */
const NEEDED: readonly OrgAccount[] = ["wages", "payable", "payg", "super", "superExp"];
const list = (words: readonly string[]): string => (words.length < 2 ? (words[0] ?? "") : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`);
const lower = (s: string): string => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);

export function setupOf(state: AppState, org: { abn: string | null }): Setup {
  const accounts = orgSettingsOf(state).accounts;
  const missing = ORG_ACCOUNTS.filter(([k]) => NEEDED.includes(k) && !accounts[k]).map(([, label]) => lower(label));
  const abn = (org.abn ?? "").replace(/\D/g, "").length === 11;
  const from = !!state.settings.payFrom;
  const started = state.emps.some((e) => e.rec?.slips?.length) || state.run?.status === "gross";
  // a business starts with a made-up fortnight: a pay frequency is theirs once it has been saved or paid
  const freq = !!state.calendars?.length || !!state.run || started;
  const cals = calendarsOf(state);
  const people = state.emps.filter((e) => e.inc !== false);
  const short = people.filter((e) => todoOf(e).length).length;
  const payer = stpPayerOf(state);
  const contact = !!(payer.contact && payer.phone && payer.email);

  const steps: SetupStep[] = [
    { key: "org", title: "Organisation details", about: "The business's ABN, and the account wages are paid from.", done: abn && from, note: abn && from ? "" : `Still needs ${list([...(abn ? [] : ["the ABN (in Accountant Genie)"]), ...(from ? [] : ["the account wages are paid from"])])}.` },
    { key: "accounts", title: "Payroll accounts", about: "The accounts in Accountant Genie your pay runs go to.", done: !missing.length, note: missing.length ? `Still needs ${list(missing)}.` : "" },
    { key: "freq", title: "Pay frequencies", about: "How often you pay people, and the next pay day.", done: freq, note: freq ? cals.map((c) => `${c.name}, next pay day ${dayMonthYear(c.pay)}`).join("; ") : "" },
    { key: "employees", title: "Employees", about: "Everyone you pay, with their tax and super details.", done: people.length > 0, note: people.length ? `${people.length === 1 ? "1 employee" : `${people.length} employees`}${short ? `, ${short === people.length && short === 1 ? "who still needs" : `${short} still ${short === 1 ? "needs" : "need"}`} details` : ""}.` : "" },
    { key: "stp", title: "Single Touch Payroll", about: "Who the ATO contacts about your pay reports.", done: contact, note: contact ? `The contact is ${payer.contact}.` : "" },
  ];
  const done = steps.filter((s) => s.done).length;
  return { steps, done, ready: done === steps.length, started };
}
