/**
 * What someone is paid when they leave, on top of their ordinary pay (2026-12-11, from Xero's final pay): unused
 * leave, notice paid out and redundancy pay. Pure. The hours are decided when their employment is ended (the
 * Employment tab suggests them), kept in `rec.final`, and go into their next pay run by themselves.
 *
 * How it is taxed (the ATO's site refuses automated reading, so these are as other sources quote its schedules):
 * - unused leave: Schedule 7. The extra tax a pay would have if a year's pays each carried a share of it, times the
 *   pays in a year; under $300, never more than 32%. After a genuine redundancy or invalidity, 32%.
 * - notice and redundancy are an employment termination payment: 17% from preservation age (60), else 32%, up to
 *   the cap, and 47% over it. A genuine redundancy is tax free up to its own limit.
 * No study loan is taken from any of it. Super is paid on notice, and on nothing else here.
 *
 * Left out: leave built up before 18 August 1993, and what is paid for someone who has died.
 */
import { emptyHours } from "./award";
import { hours as hf, money as m, r2 } from "./format";
import { periodEnd } from "./dates";
import type { Employee, FinalPay, LeaveRequest, LeaveTypeOn, PayLine, Payslip, Settings } from "./types";
import { leaveBalance } from "./leave-book";

const iso = (d: Date | null): string => (d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}` : "");
export const isFinalLine = (k: string): boolean => k.startsWith("fin-");
/** Reasons with no final pay worked out: it is taxed in a way of its own, or their job carries on elsewhere. */
export const NO_FINAL: readonly string[] = ["Deceased"];

/** It goes in the pay run their last day is in, or the first after it. An unscheduled one only has to be paid after it. */
export const finalDue = (f: Pick<FinalPay, "on">, settings: Pick<Settings, "start" | "freq" | "pay" | "back">): boolean => f.on <= iso(periodEnd(settings)) || (!!settings.back && f.on <= settings.pay);
/** They had left before the pay period began: the pay is their final pay and nothing else. */
export const gone = (f: Pick<FinalPay, "on"> | undefined, settings: Pick<Settings, "start" | "back">): boolean => !!f && !settings.back && f.on < settings.start;
/** Takes off what was typed for someone who had left before the pay period began. */
export function clearIfGone(e: Employee, f: FinalPay | undefined, settings: Pick<Settings, "start" | "back">): void {
  if (!gone(f, settings)) return;
  e.hrs = emptyHours();
  e.allow = {};
  e.bons = [];
}

/** The final pay's lines. `base` is their hourly rate. */
export function finalLines(f: FinalPay, base: number, loadPct: number): PayLine[] {
  const out: PayLine[] = [];
  const add = (k: string, l: string, h: number, rate: number, amt: number, ote: boolean, expr: string, why: string) => {
    if (amt > 0) out.push({ k: `fin-${k}`, l, h, pct: 0, rate, amt, ote, kind: "item", allowed: true, why, extra: 0, expr });
  };
  const of = (h: number) => r2(h * base);
  const expr = (h: number) => `${hf(h)} hrs × ${m(base)}`;
  add("al", "Unused annual leave", f.al, base, of(f.al), false, expr(f.al), "Paid out because they are leaving. No super on it.");
  if (f.load) add("load", `Leave loading ${loadPct}% on unused leave`, 0, 0, r2((of(f.al) * loadPct) / 100), false, `${m(of(f.al))} × ${loadPct}%`, "They get what they would have been paid on leave.");
  add("lsl", "Unused long service leave", f.lsl, base, of(f.lsl), false, expr(f.lsl), "Paid out because they are leaving. No super on it.");
  add("not", "Pay in lieu of notice", f.notice, base, of(f.notice), true, expr(f.notice), "Notice they don't work. Super is paid on it.");
  add("red", "Redundancy pay", f.red, base, of(f.red), false, expr(f.red), "For losing their job. No super on it.");
  return out;
}

/** By the year a tax year ends in: the cap on a termination payment, and what a genuine redundancy has tax free. */
const LIMITS: Record<string, { cap: number; free: number; each: number }> = {
  "2026": { cap: 260_000, free: 13_100, each: 6_552 },
  "2027": { cap: 270_000, free: 13_598, each: 6_801 },
};
/** What else they were paid in the year counts against this, for a payment that isn't a genuine redundancy's. */
const WHOLE_INCOME_CAP = 180_000;
const PENSION_AGE = 67;
const PRESERVATION_AGE = 60;
/** Leave from before this day has tax rates of its own. */
const OLD_LEAVE = "1993-08-18";

export interface FinalTax {
  tax: number;
  /** Tax on the termination payment alone (it is in `tax`). */
  etpTax: number;
  leave: number;
  /** Tax free (lump sum D). */
  free: number;
  /** The termination payment: a redundancy's (code R), and any other (code O). */
  etpR: number;
  etpO: number;
  /** 32% was taken from the leave: lump sum A. */
  lumpA: boolean;
  expr: string;
  /** What is to be checked by hand. */
  missing: string;
}

const ageAt = (dob: string | undefined, day: string): number | null => (dob && /^\d{4}-\d{2}-\d{2}$/.test(dob) ? +day.slice(0, 4) - +dob.slice(0, 4) - (day.slice(5) < dob.slice(5) ? 1 : 0) : null);
/** Whole years from one day to another. */
export const wholeYears = (from: string, to: string): number => Math.max(0, ageAt(from, to) ?? 0);

export interface FinalTaxInput {
  f: FinalPay;
  lines: readonly PayLine[];
  pay: string;
  ppy: number;
  started: string;
  dob: string | undefined;
  resident: boolean;
  /** Scale 4: the percent taken with no TFN; else null. */
  noTfn: number | null;
  /** A usual pay, and the tax on a pay of so much. */
  normal: number;
  taxOf: (pay: number) => number;
  /** Their taxable pay this financial year, with this pay's own. */
  income: number;
}

export function finalTax(x: FinalTaxInput): FinalTax {
  const { f } = x;
  const sum = (...ks: string[]) => r2(x.lines.filter((l) => ks.includes(l.k)).reduce((n, l) => n + l.amt, 0));
  const leave = sum("fin-al", "fin-load", "fin-lsl");
  const notice = sum("fin-not");
  const red = sum("fin-red");
  const year = String(+x.pay.slice(0, 4) + (x.pay.slice(5, 7) >= "07" ? 1 : 0));
  const limits = LIMITS[year];
  const redundancy = f.genuine && f.reason === "Redundancy";
  const age = ageAt(x.dob, x.pay);
  const words: string[] = [];
  const missing: string[] = [];

  // 1. the leave
  let leaveTax = 0;
  if (leave > 0) {
    if (x.noTfn !== null) {
      leaveTax = Math.floor((leave * x.noTfn) / 100);
      words.push(`unused leave ${m(leave)} × ${x.noTfn}%`);
    } else if (f.genuine) {
      leaveTax = Math.floor((leave * 32) / 100);
      words.push(`unused leave ${m(leave)} × 32%`);
    } else {
      const share = Math.floor(leave / x.ppy);
      const more = Math.max(0, x.taxOf(r2(x.normal + share)) - x.taxOf(x.normal));
      leaveTax = r2(more * x.ppy);
      const low = leave < 300 && leaveTax > Math.floor((leave * 32) / 100);
      if (low) leaveTax = Math.floor((leave * 32) / 100);
      words.push(low ? `unused leave ${m(leave)} × 32%` : `unused leave ${m(leave)} ÷ ${x.ppy} = ${m(share, 0)} a pay, ${m(more)} more tax × ${x.ppy}`);
      leaveTax = Math.min(leaveTax, leave);
    }
    if (!x.started) missing.push("Enter their start date: leave from before 18 August 1993 is taxed differently");
    else if (x.started < OLD_LEAVE) missing.push("They started before 18 August 1993: some of their leave may be taxed differently, so check it");
  }

  // 2. notice and redundancy
  const pool = redundancy ? r2(notice + red) : 0;
  let free = 0;
  if (pool > 0) {
    if (!limits) missing.push("Payroll doesn't have this year's tax-free amount for a redundancy");
    else if (!x.started) missing.push("Enter their start date: their tax-free amount depends on it");
    else if (age !== null && age >= PENSION_AGE) missing.push("Past pension age a redundancy isn't tax free");
    else free = r2(Math.min(pool, limits.free + limits.each * wholeYears(x.started, f.on)));
  }
  const etpR = r2(pool - free);
  const etpO = r2(notice + red - pool);
  let etpTax = 0;
  if (etpR + etpO > 0) {
    const off = x.resident ? 0 : 2;
    // their age at the end of the financial year
    const old = ageAt(x.dob, `${year}-06-30`);
    const low = (old !== null && old >= PRESERVATION_AGE ? 17 : 32) - off;
    const top = 47 - off;
    if (old === null) missing.push("Enter their date of birth: from age 60 less tax is taken");
    if (!limits) missing.push("Payroll doesn't have this year's cap on termination payments");
    const cap = limits?.cap ?? 0;
    const inR = Math.min(etpR, cap);
    const inO = Math.min(etpO, Math.max(0, Math.min(r2(cap - inR), r2(WHOLE_INCOME_CAP - x.income - leave))));
    const over = r2(etpR + etpO - inR - inO);
    if (x.noTfn !== null) {
      etpTax = Math.floor(((etpR + etpO) * x.noTfn) / 100);
      words.push(`termination payment ${m(r2(etpR + etpO))} × ${x.noTfn}%`);
    } else {
      etpTax = Math.floor(r2(((inR + inO) * low + over * top) / 100));
      words.push(`termination payment ${m(r2(inR + inO))} × ${low}%${over > 0 ? ` + ${m(over)} × ${top}%` : ""}`);
    }
  }
  if (free > 0) words.push(`${m(free)} tax free`);
  return { tax: r2(leaveTax + etpTax), etpTax, leave, free, etpR, etpO, lumpA: f.genuine, expr: words.join("; "), missing: missing.length ? `${missing.join(". ")}.` : "" };
}

/* ---------- what to suggest ---------- */

/** Weeks of notice in the National Employment Standards, by whole years of service; a week more over 45 with two years. */
export function noticeWeeks(years: number, age: number | null): number {
  return (years < 1 ? 1 : years < 3 ? 2 : years < 5 ? 3 : 4) + (age !== null && age > 45 && years >= 2 ? 1 : 0);
}
/** Weeks of redundancy pay in the same standards. */
export function redundancyWeeks(years: number): number {
  return years < 1 ? 0 : years >= 10 ? 12 : [4, 6, 7, 8, 10, 11, 13, 14, 16][years - 1];
}

/** What the form starts with. Weeks, where it asks for weeks; everything can be changed. */
export function suggestFinal(x: {
  e: Pick<Employee, "type" | "hpw">;
  on: string;
  reason: string;
  started: string;
  dob?: string;
  types: readonly LeaveTypeOn[];
  requests: readonly LeaveRequest[];
  slips: readonly Payslip[];
}): { al: number; lsl: number; notice: number; red: number } {
  // leave they asked for after their last day isn't taken
  const asked = x.requests.filter((r) => r.start <= x.on);
  const left = (key: "al" | "lsl") => Math.max(0, r2(leaveBalance(x.types, asked, key, x.on, x.e, "", x.slips) ?? 0));
  const casual = x.e.type === "cas";
  const lsl = x.types.find((t) => t.key === "lsl")?.payOut ? left("lsl") : 0;
  if (x.reason === "Transferred" || NO_FINAL.includes(x.reason)) return { al: 0, lsl: 0, notice: 0, red: 0 };
  const years = x.started ? wholeYears(x.started, x.on) : null;
  const sacked = x.reason === "Redundancy" || x.reason === "Dismissed";
  return {
    al: casual ? 0 : left("al"),
    lsl,
    notice: casual || !sacked || years === null ? 0 : noticeWeeks(years, ageAt(x.dob, x.on)),
    red: casual || x.reason !== "Redundancy" || years === null ? 0 : redundancyWeeks(years),
  };
}
