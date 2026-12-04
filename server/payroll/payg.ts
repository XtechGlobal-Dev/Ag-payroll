/**
 * Step 8: PAYG tax (ATO Schedule 1), super and net pay. Pure functions only, like the gross pay engine.
 * The rules match the Gross Pay Run Classic artifact (version 1796265854-168f), including its whole-cent and
 * integer-coefficient arithmetic, except where the law differs (Payroll addition, user decision 2026-12-04): Scale 4
 * applies the rate to the pay's own earnings, and three cells of the 2024–26 table follow the instruments. Rules the artifact leaves out (HELP/STSL, the maximum contribution base,
 * salary sacrifice, Schedule 5 bonuses…) are listed in docs/PHASE3.md Part 5 and are not built here.
 */
import { money as m, r2 } from "./format";
import { NO_WITHHOLDING, PAYDAY_SUPER_FROM, superRateFor, taxTableFor, wholeDollars as hfd, coef, type TaxRow, type TaxTable } from "./tax-tables";
import { tfnCheck } from "./tfn";
import type { Computation, Employee, PayLine, Settings } from "./types";

export type TaxScaleNum = 1 | 2 | 3 | 4 | 5 | 6;
export interface TaxScale {
  /** Row set in the tax table, or 4R / 4F for no TFN (resident / foreign resident). */
  code: "1" | "2" | "3" | "4R" | "4F" | "5" | "6";
  num: TaxScaleNum;
  /** "Scale 2 · tax-free threshold" */
  short: string;
  name: string;
  why: string;
}

/** The six scales, for the picker grid: number, what it is, who it's for. */
export const SCALE_INFO: ReadonlyArray<readonly [TaxScaleNum, string, string]> = [
  [1, "No tax-free threshold", "Resident, e.g. a second job"],
  [2, "Tax-free threshold claimed", "Resident, main job"],
  [3, "Foreign resident", "Taxed from the first dollar"],
  [4, "No TFN given", "47% resident · 45% foreign"],
  [5, "Full Medicare exemption", "Threshold claimed, no levy"],
  [6, "Half Medicare exemption", "Threshold claimed, half levy"],
];

/** The tax scale from the TFN declaration (step 2). */
export function taxScaleFor(e: Employee): TaxScale {
  const t = tfnCheck(e.tfn);
  const mc = e.medicare || "none";
  if (t.s !== "ok")
    return {
      code: e.resident ? "4R" : "4F",
      num: 4,
      short: e.resident ? "Scale 4 · no TFN, 47%" : "Scale 4 · no TFN, 45%",
      name: e.resident ? "Scale 4 · no TFN quoted, resident" : "Scale 4 · no TFN quoted, foreign resident",
      why:
        (t.s === "none"
          ? `No TFN on the declaration, so tax is taken at the top rate (${e.resident ? 47 : 45}%) from every dollar.`
          : "The TFN fails the check-digit test, so it is treated as not quoted until it is fixed in step 2.") +
        (mc !== "none" ? " The Medicare levy exemption is not used: Scales 5 and 6 need a valid TFN (and the tax-free threshold claimed)." : ""),
    };
  if (!e.resident)
    return {
      code: "3",
      num: 3,
      short: "Scale 3 · foreign resident",
      name: "Scale 3 · foreign resident",
      why: "Foreign residents pay tax from the first dollar, can't claim the tax-free threshold and don't pay the Medicare levy." + (e.tft ? " Their tax-free threshold claim is ignored." : ""),
    };
  if (e.tft && mc === "full")
    return {
      code: "5",
      num: 5,
      short: "Scale 5 · full Medicare exemption",
      name: "Scale 5 · tax-free threshold + full Medicare levy exemption",
      why: "Resident claiming the tax-free threshold who is fully exempt from the 2% Medicare levy (Medicare levy variation declaration), so no levy is in the rates.",
    };
  if (e.tft && mc === "half")
    return {
      code: "6",
      num: 6,
      short: "Scale 6 · half Medicare exemption",
      name: "Scale 6 · tax-free threshold + half Medicare levy exemption",
      why: "Resident claiming the tax-free threshold who is exempt from half the Medicare levy (Medicare levy variation declaration).",
    };
  const mcNote = mc !== "none" ? " A Medicare levy exemption only changes the scale (to 5 or 6) when the tax-free threshold is claimed, so it doesn't apply here." : "";
  return e.tft
    ? { code: "2", num: 2, short: "Scale 2 · tax-free threshold", name: "Scale 2 · tax-free threshold claimed", why: "Australian resident claiming the tax-free threshold from this employer. Pays the full Medicare levy." }
    : { code: "1", num: 1, short: "Scale 1 · no tax-free threshold", name: "Scale 1 · no tax-free threshold", why: "Australian resident not claiming the tax-free threshold here (usually a second job)." + mcNote };
}

/** `n` business days (Monday to Friday) after a date. Public holidays aren't skipped (pending addition F). */
export function businessDaysAfter(iso: string, n: number): Date {
  const d = new Date(iso + "T00:00:00");
  while (n > 0) {
    d.setDate(d.getDate() + 1);
    const w = d.getDay();
    if (w !== 0 && w !== 6) n--;
  }
  return d;
}

/** Quarterly super due date before Payday Super: the 28th of the month after the quarter, moved off a weekend. */
export function quarterDue(iso: string): Date {
  const y = +iso.slice(0, 4);
  const mo = +iso.slice(5, 7);
  const [qy, qm] = mo >= 10 ? [y + 1, 0] : mo >= 7 ? [y, 9] : mo >= 4 ? [y, 6] : [y, 3];
  const d = new Date(qy, qm, 28);
  const w = d.getDay();
  if (w === 6) d.setDate(30);
  else if (w === 0) d.setDate(29);
  return d;
}

export type PayPeriodCode = "W" | "F" | "M";

export interface Payg {
  /** False when there is no tax table for the payment date (before 1 July 2024): no tax is worked out. */
  ok: boolean;
  tbl: TaxTable | null;
  sc: TaxScale;
  F: PayPeriodCode;
  /** Lines paid without withholding (overtime meal, vehicle), and their total. */
  noWh: PayLine[];
  noWhAmt: number;
  taxable: number;
  code4: boolean;
  superPct: number;
  /** Super on top of the pay: OTE × rate, half up to the cent. */
  sup: number;
  superDue: Date;
  /** Payment date on or after 1 July 2026 (Payday Super). */
  payday: boolean;
  ppy: number;
  /** Weekly earnings, cents dropped. */
  wk: number;
  /** Monthly pay ending in 33 cents had 1 cent added. */
  adj33: boolean;
  convText: string;
  /** Scale 4: the no-TFN percent. */
  rate?: number;
  /** Scale 4: the pay's taxable earnings in whole dollars (the rate applies to these, not to weekly earnings). */
  whole?: number;
  rows?: readonly TaxRow[];
  /** Index of the row used. */
  band?: number;
  /** Under the first row's limit: no tax. */
  nil?: boolean;
  a?: number;
  b?: number;
  /** y = a × x − b, and a × x, in dollars. */
  y?: number;
  ax?: number;
  /** Tax for one week, whole dollars (0 on Scale 4, which works on the pay's own earnings). */
  weekly: number;
  formulaText: string;
  /** PAYG tax for the pay period, whole dollars. */
  tax: number;
  backText: string;
  net: number;
  cost: number;
  /** Tax as a percent of gross, one decimal. */
  share: number;
  yearTax: number;
  yearGross: number;
}

const PERIOD_CODE: Record<Settings["freq"], PayPeriodCode> = { weekly: "W", fortnightly: "F", monthly: "M" };

/** PAYG tax, super and net pay for one employee's pay (step 8). */
export function payg(e: Employee, c: Computation, settings: Settings): Payg {
  const pay = settings.pay || "";
  const F = PERIOD_CODE[settings.freq] ?? "F";
  const tbl = taxTableFor(pay);
  const sc = taxScaleFor(e);
  const noWh = c.all.filter((L) => NO_WITHHOLDING[L.k] && L.amt > 0);
  const noWhAmt = r2(noWh.reduce((s, L) => s + L.amt, 0));
  const taxable = Math.max(0, r2(c.gross - noWhAmt));
  const superPct = superRateFor(pay);
  const supC = Math.floor((Math.round(c.ote * 100) * superPct * 100 + 5000) / 10000);
  const payday = pay >= PAYDAY_SUPER_FROM;

  // 1. weekly earnings in whole dollars (cents dropped)
  const cents = Math.round(taxable * 100);
  let g = cents;
  let adj33 = false;
  let wk: number;
  let convText: string;
  if (F === "W") {
    wk = Math.floor(cents / 100);
    convText = `${m(taxable)} a week → drop the cents`;
  } else if (F === "F") {
    wk = Math.floor(cents / 200);
    convText = `${m(taxable)} ÷ 2 = ${m(cents / 200)} a week → drop the cents`;
  } else {
    if (cents % 100 === 33) {
      g = cents + 1;
      adj33 = true;
    }
    wk = Math.floor((g * 3) / 1300);
    // The artifact divides by 100 once more here, showing the weekly figure a hundred times too small; fixed in Payroll.
    convText = `${m(g / 100)} × 3 ÷ 13 = ${m(r2((g * 3) / 1300))} a week → drop the cents${adj33 ? " (1 cent added: pay ends in 33c)" : ""}`;
  }

  const p: Payg = {
    ok: !!tbl, tbl, sc, F, noWh, noWhAmt, taxable, code4: sc.code[0] === "4", superPct, sup: supC / 100,
    superDue: payday ? businessDaysAfter(pay, 7) : quarterDue(pay || "2026-01-01"), payday, ppy: c.ppy,
    wk, adj33, convText, weekly: 0, formulaText: "", tax: 0, backText: "", net: 0, cost: 0, share: 0, yearTax: 0, yearGross: 0,
  };

  // Scale 4 (no TFN), Payroll addition (user decision 2026-12-04): Schedule 1 applies the rate to the pay's own
  // earnings, "ignoring any cents in earnings and in the withholding result". The artifact goes through weekly
  // earnings and back, which can be a dollar out (Zara: 47% x $1,425 = $669, not 47% x $712 = $334 x 2 = $668).
  if (tbl && p.code4) {
    const per = { W: "week", F: "fortnight", M: "month" }[F];
    p.rate = tbl.noTfn[sc.code === "4R" ? "R" : "F"];
    p.whole = Math.floor(cents / 100);
    p.tax = Math.floor((p.whole * p.rate) / 100);
    p.convText = `${m(taxable)} this ${per} → drop the cents`;
    p.formulaText = `${p.rate}% × ${hfd(p.whole)} = $${((p.whole * p.rate) / 100).toFixed(2)} → drop the cents = ${hfd(p.tax)}`;
    p.backText = "";
  }

  // 2. weekly tax (every scale but 4)
  if (tbl && !p.code4) {
    const rows = tbl.scales[sc.code as keyof TaxTable["scales"]];
    let i = rows.findIndex((r) => r[0] !== null && wk < r[0]);
    if (i < 0) i = rows.length - 1;
    p.rows = rows;
    p.band = i;
    const [, a, b] = rows[i];
    if (a === null || b === null) {
      p.nil = true;
      p.weekly = 0;
      p.formulaText = `Under ${hfd(rows[0][0] ?? 0)} a week on this scale: no tax`;
    } else {
      p.a = a;
      p.b = b;
      const x = wk * 100 + 99;
      const y = a * x - b * 100;
      p.y = y / 1e6;
      p.ax = (a * x) / 1e6;
      p.weekly = Math.max(0, Math.floor((y + 500000) / 1e6));
      p.formulaText = `${coef(a)} × ${wk}.99 ${b < 0 ? "+" : "−"} ${coef(Math.abs(b))} = ${p.y.toFixed(4)} → nearest dollar = ${hfd(p.weekly)}`;
    }
  }

  // 3. back to the pay period
  if (p.code4) {
    // Scale 4 is already worked out on the pay period's earnings.
  } else if (F === "W") {
    p.tax = p.weekly;
    p.backText = "Weekly pay: the weekly tax is the tax";
  } else if (F === "F") {
    p.tax = p.weekly * 2;
    p.backText = `${hfd(p.weekly)} × 2 = ${hfd(p.tax)}`;
  } else {
    p.tax = Math.floor((p.weekly * 26 + 3) / 6);
    p.backText = `${hfd(p.weekly)} × 13 ÷ 3 = $${((p.weekly * 13) / 3).toFixed(2)} → nearest dollar = ${hfd(p.tax)}`;
  }
  if (!tbl) p.tax = 0;

  p.net = r2(c.gross - p.tax);
  p.cost = r2(c.gross + p.sup);
  p.share = c.gross ? Math.round((p.tax / c.gross) * 1000) / 10 : 0;
  p.yearTax = p.tax * c.ppy;
  p.yearGross = r2(c.gross * c.ppy);
  return p;
}

/** Run totals for the summary strip: W1 (gross), W2 (PAYG tax), super and net pay. */
export function runTotals(items: ReadonlyArray<{ c: Computation; p: Payg }>): { gross: number; tax: number; sup: number; net: number; ote: number } {
  const sum = (f: (x: { c: Computation; p: Payg }) => number) => r2(items.reduce((s, x) => s + f(x), 0));
  return { gross: sum((x) => x.c.gross), ote: sum((x) => x.c.ote), tax: sum((x) => x.p.tax), sup: sum((x) => x.p.sup), net: sum((x) => x.p.net) };
}
