/**
 * Step 8: PAYG tax (ATO Schedule 1), super and net pay. Pure functions only, like the gross pay engine.
 * The rules match the Gross Pay Run Classic artifact (version 1796265854-168f), including its whole-cent and
 * integer-coefficient arithmetic, except where the law differs (Payroll addition, user decision 2026-12-04): Scale 4
 * applies the rate to the pay's own earnings, and three cells of the 2024–26 table follow the instruments.
 *
 * Payroll addition (user request 2026-12-11, "saved but the pay run ignores it: fix all"): the Taxes tab's answers
 * (study loans, seniors, entertainers, horticulture, working holiday makers, a variation, offsets, extra tax, TFN
 * exemptions), contractors, and the pay template's deductions, super and reimbursements. The figures are in
 * schedules.ts. Still left out (docs/PHASE3.md Part 5): the maximum contribution base, the Schedule 5 bonus method
 * and limits on untaxed allowances.
 */
import { finalTax, gone, isFinalLine, type FinalTax } from "./final-pay";
import { money as m, r2 } from "./format";
import { keptLines, payInputsOf, PRE_TAX_TYPE, SG_TYPE, tfnExcuse } from "./pay-inputs";
import { superHoliday } from "./holidays";
import { actorRows, HORT_PCT, OFFSET_FACTOR, PROMO_PCT, seniorRows, stslRows, UNDER_18_LIMIT, whmPercent, type Marital } from "./schedules";
import { NO_WITHHOLDING, PAYDAY_SUPER_FROM, superRateFor, taxTableFor, wholeDollars as hfd, coef, type TaxRow, type TaxTable } from "./tax-tables";
import { tfnCheck } from "./tfn";
import type { Computation, Employee, PayAdd, PayLine, Settings } from "./types";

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

/** The tax scale from the TFN declaration (step 2). `pay` is the pay day, for someone waiting for a TFN. */
export function taxScaleFor(e: Employee, pay = ""): TaxScale {
  const excuse = tfnExcuse(e, pay);
  // a pension, or a TFN applied for, counts as a TFN; being under 18 is dealt with by `payg`
  if (excuse === "pensioner" || excuse === "awaiting") {
    const s = scaleOf(e, "ok");
    return { ...s, why: (excuse === "pensioner" ? "No TFN on file, but they said they get a pension, which counts as quoting one. " : "They are waiting for a TFN, which counts as quoting one for 28 days from the day they said so. ") + s.why };
  }
  return scaleOf(e, tfnCheck(e.tfn).s);
}

function scaleOf(e: Employee, tfn: "ok" | "none" | "bad"): TaxScale {
  const mc = e.medicare || "none";
  const t = { s: tfn };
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

/** `n` business days after a date: Monday to Friday, less the public holidays Payday Super skips. */
export function businessDaysAfter(iso: string, n: number): Date {
  const d = new Date(iso + "T00:00:00");
  while (n > 0) {
    d.setDate(d.getDate() + 1);
    const w = d.getDay();
    const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    if (w !== 0 && w !== 6 && !superHoliday(day)) n--;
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

/**
 * How the tax is worked out: from a Schedule 1 scale ("scale"), from another schedule's table ("seniors", "actors"),
 * at a flat percent of the pay, or not at all.
 */
export type TaxMethod = "scale" | "seniors" | "actors" | "whm" | "horticulture" | "promo" | "variation" | "under18" | "contractor";

/** Something added to the tax, or taken off it, after the scale: an offset (below 0), a study loan, extra tax. */
export interface TaxPart {
  k: "offset" | "stsl" | "extra" | "final" | "typed";
  l: string;
  amt: number;
  expr: string;
}

export interface Payg {
  /** False when there is no tax table for the payment date (before 1 July 2024): no tax is worked out. */
  ok: boolean;
  tbl: TaxTable | null;
  sc: TaxScale;
  F: PayPeriodCode;
  /** Lines paid without withholding (overtime meal, vehicle), or taxed on their own (a final pay's), and their total. */
  noWh: PayLine[];
  noWhAmt: number;
  taxable: number;
  /** A final pay's tax, when there is one in it (final-pay.ts). It is in `tax`. */
  final: FinalTax | null;
  /** An unscheduled pay: what was already paid and withheld for the same pay period, taxed together with this. */
  before: { taxable: number; tax: number } | null;
  code4: boolean;
  superPct: number;
  /** What super is worked out on: OTE, less any deduction that reduces it. */
  superBase: number;
  /** Super on top of the pay: that × rate, half up to the cent. */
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
  /** PAYG tax for the pay period, with the parts below. */
  tax: number;
  /** The tax before them. */
  baseTax: number;
  parts: TaxPart[];
  how: { method: TaxMethod; short: string; name: string; why: string };
  /** No formula: a percent of the pay, or nothing at all (Scale 4 has `code4` instead). */
  flat: boolean;
  /** Where the rows came from. */
  src: string;
  /** Something the tax should have and doesn't, in words ("" when nothing is missing). */
  missing: string;
  backText: string;
  net: number;
  cost: number;
  /** Tax as a percent of gross, one decimal. */
  share: number;
  yearTax: number;
  yearGross: number;
  /** Deductions, reimbursements and extra super from the pay template. */
  adds: PayAdd[];
  /** Their totals: off before tax, off after tax, added to the pay. */
  pre: number;
  post: number;
  reimb: number;
  /** Super on top of the guarantee: the employer's extra, what they sacrificed, and what they put in themselves. */
  moreSuper: number;
  /** Gross less what came off before tax: the W1 figure (nothing for a contractor with no tax taken). */
  w1: number;
}

const PERIOD_CODE: Record<Settings["freq"], PayPeriodCode> = { weekly: "W", fortnightly: "F", monthly: "M" };

/** PAYG tax, super and net pay for one employee's pay (step 8). */
export function payg(e: Employee, c: Computation, settings: Settings): Payg {
  const p = work(e, c, settings, 0);
  // a deduction can depend on the tax, so what it takes off the super base is known only now
  const less = r2(p.adds.filter((x) => x.noSuper).reduce((s, x) => s + x.amt, 0));
  return less ? work(e, c, settings, less) : p;
}

/** `less` comes off what super is worked out on. */
function work(e: Employee, c: Computation, settings: Settings, less: number): Payg {
  const pay = settings.pay || "";
  const F = PERIOD_CODE[settings.freq] ?? "F";
  const tbl = taxTableFor(pay);
  const inp = payInputsOf(e);
  const sc = taxScaleFor(e, pay);
  const noWh = c.all.filter((L) => (NO_WITHHOLDING[L.k] || L.untaxed || isFinalLine(L.k)) && L.amt > 0);
  const last = c.all.filter((L) => isFinalLine(L.k));
  // deductions and the like are for the ordinary pay
  const usual = last.length ? { ...c, gross: r2(c.gross - last.reduce((s, L) => s + L.amt, 0)) } : c;
  const noWhAmt = r2(noWh.reduce((s, L) => s + L.amt, 0));
  const superPct = superRateFor(pay);
  const superBase = r2(Math.max(0, c.ote - less));
  const superOf = (pct: number) => Math.floor((Math.round(superBase * 100) * pct * 100 + 5000) / 10000) / 100;
  const tpl = templateAdds(e, usual, inp, settings, superBase, superOf, superPct, r2(Math.max(0, c.gross - noWhAmt)));
  const adds = tpl.before;
  const pre = r2(adds.filter((x) => x.kind === "pre").reduce((s, x) => s + x.amt, 0));
  const own = Math.max(0, r2(c.gross - noWhAmt - pre));
  const before = own > 0 ? paidBefore(inp, settings) : null;
  const taxable = r2(own + (before?.taxable ?? 0));
  const statutory = superOf(superPct);
  // a contractor gets the super guarantee only when their pay template has a line for it
  const sup = inp.contractor ? tpl.sg ?? 0 : Math.max(statutory, tpl.sg ?? 0);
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
    ok: !!tbl, tbl, sc, F, noWh, noWhAmt, taxable: own, final: null, before, code4: sc.code[0] === "4", superPct, superBase, sup,
    superDue: payday ? businessDaysAfter(pay, 7) : quarterDue(pay || "2026-01-01"), payday, ppy: c.ppy,
    wk, adj33, convText, weekly: 0, formulaText: "", tax: 0, backText: "", net: 0, cost: 0, share: 0, yearTax: 0, yearGross: 0, adds,
    baseTax: 0, parts: [], how: { method: "scale", short: sc.short, name: sc.name, why: sc.why }, flat: false, src: tbl?.src ?? "", missing: "",
    pre, post: 0, reimb: 0, moreSuper: 0, w1: 0,
  };
  const flat = flatRate(e, inp, pay, F, taxable, sc);
  if (flat) {
    p.how = flat.how;
    p.flat = true;
    p.code4 = false;
  }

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

  // a flat percent of the pay, or nothing (Payroll addition 2026-12-11)
  if (tbl && flat) {
    const per = { W: "week", F: "fortnight", M: "month" }[F];
    p.rate = flat.pct;
    p.whole = Math.floor(cents / 100);
    const raw = (p.whole * Math.round(flat.pct * 100)) / 10000;
    p.tax = flat.drop ? Math.floor(raw) : Math.floor(raw + 0.5);
    p.convText = `${m(taxable)} this ${per} → drop the cents`;
    p.formulaText = flat.pct ? `${flat.pct}% × ${hfd(p.whole)} = $${raw.toFixed(2)} → ${flat.drop ? "drop the cents" : "nearest dollar"} = ${hfd(p.tax)}` : "Nothing to withhold";
  }

  // 2. weekly tax (every scale but 4)
  if (tbl && !p.code4 && !flat) {
    let rows = tbl.scales[sc.code as keyof TaxTable["scales"]];
    const other = otherTable(e, inp, pay);
    if (other) {
      p.how = other.how;
      if (other.rows) {
        rows = other.rows;
        p.src = other.src;
      } else p.missing = other.missing;
    }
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
  if (p.code4 || flat) {
    // Scale 4 and the flat rates are already worked out on the pay period's earnings.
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
  p.baseTax = p.tax;

  // 4. what comes off the tax or goes on it (Payroll addition 2026-12-11)
  if (tbl && taxable > 0) {
    if (!flat && !p.code4 && inp.tax.offset > 0 && ["2", "5", "6"].includes(sc.code)) {
      const f = OFFSET_FACTOR[F];
      const each = Math.floor((inp.tax.offset * f) / 1000 + 0.5);
      const amt = Math.min(each, p.baseTax);
      if (amt > 0) p.parts.push({ k: "offset", l: "Tax offset", amt: -amt, expr: `${m(inp.tax.offset)} a year × ${f / 10}% = ${hfd(each)}${amt < each ? ", but never more than the tax" : ""}` });
    }
    if (e.help && !flat && !p.code4 && p.how.method !== "actors") {
      const s = stslRows(pay, sc.code !== "1");
      if (!s) p.missing = "Their study loan isn't in this tax: Payroll has the ATO's loan table for pay days from 24 September 2025.";
      else {
        const row = s.rows.find((r) => r[0] === null || wk < r[0])!;
        const wkly = row[1] === null || row[2] === null ? 0 : Math.max(0, Math.floor((row[1] * (wk * 100 + 99) - row[2] * 100 + 500000) / 1e6));
        const amt = F === "W" ? wkly : F === "F" ? wkly * 2 : Math.floor((wkly * 26 + 3) / 6);
        if (amt > 0)
          p.parts.push({ k: "stsl", l: "Study loan", amt, expr: `${coef(row[1]!)} × ${wk}.99${row[2] ? ` − ${coef(row[2])}` : ""} → ${hfd(wkly)} a week${F === "W" ? "" : F === "F" ? " × 2" : " × 13 ÷ 3"}` });
      }
    }
    if (p.how.method !== "contractor" && p.how.method !== "variation" && p.how.method !== "under18" && inp.tax.extra > 0) p.parts.push({ k: "extra", l: "Extra tax they asked for", amt: inp.tax.extra, expr: "each pay" });
    p.tax = Math.min(r2(p.baseTax + p.parts.reduce((s, x) => s + x.amt, 0)), taxable);
    if (before) p.tax = Math.min(r2(Math.max(0, p.tax - before.tax)), own);
    // typed on the payslip: more tax, or less
    const typed = r2(Math.min(Math.max(p.tax + (+(e.taxMore ?? 0) || 0), 0), Math.max(own, p.tax)) - p.tax);
    if (typed) {
      p.parts.push({ k: "typed", l: "Tax adjustment", amt: typed, expr: "typed on the payslip" });
      p.tax = r2(p.tax + typed);
    }
  }

  // 5. what they are paid for leaving is taxed on its own (final-pay.ts)
  if (tbl && last.length && inp.final && p.how.method !== "contractor") {
    const alone: Employee = { ...e, help: false, once: undefined, skip: undefined, taxMore: undefined, pay: { ...inp, final: undefined, lines: [], pays: [], tax: { ...inp.tax, extra: 0, offset: 0 } } };
    const normal = e.type === "cas" ? taxable : e.basis === "salary" ? r2((+e.salary || 0) / c.ppy) : r2(c.base * c.hpw * c.weeks);
    const fy = `${+pay.slice(0, 4) - (pay.slice(5, 7) < "07" ? 1 : 0)}-07-01`;
    p.final = finalTax({
      f: inp.final, lines: last, pay, ppy: c.ppy, started: e.started ?? "", dob: e.personal?.dob, resident: e.resident,
      noTfn: p.code4 ? (p.rate ?? null) : null,
      normal,
      taxOf: (gross) => work(alone, { ...c, all: [], items: [], gross, ote: 0 }, settings, 0).tax,
      income: r2(own + inp.paid.filter((x) => x.pay >= fy && x.pay < pay).reduce((s, x) => s + x.amt, 0)),
    });
    if (p.final.tax > 0) p.parts.push({ k: "final", l: "Tax on the final pay", amt: p.final.tax, expr: p.final.expr });
    if (p.final.missing) p.missing = [p.missing, p.final.missing].filter(Boolean).join(" ");
    p.tax = r2(p.tax + p.final.tax);
  }

  // 6. what else the pay template takes off or adds
  let left = r2(c.gross - p.pre - p.tax);
  for (const x of tpl.after(r2(usual.gross - p.tax + (p.final?.tax ?? 0)))) {
    if (x.kind === "post") {
      x.amt = Math.min(x.amt, Math.max(0, left));
      left = r2(left - x.amt);
    }
    if (x.amt > 0) adds.push(x);
  }
  const total = (kind: PayAdd["kind"]) => r2(adds.filter((x) => x.kind === kind).reduce((s, x) => s + x.amt, 0));
  p.post = total("post");
  p.reimb = total("reimb");
  p.moreSuper = r2(adds.filter((x) => x.fund).reduce((s, x) => s + x.amt, 0));
  p.w1 = p.how.method === "contractor" ? 0 : r2(c.gross - (p.final?.free ?? 0) - adds.reduce((s, x) => s + (offW1(x) ? x.amt : 0), 0));

  p.net = r2(c.gross - p.pre - p.tax - p.post + p.reimb);
  p.cost = r2(c.gross + p.reimb + p.sup + total("super"));
  p.share = c.gross ? Math.round((p.tax / c.gross) * 1000) / 10 : 0;
  p.yearTax = r2(p.tax - (p.final?.tax ?? 0) - p.parts.reduce((s, x) => s + (x.k === "typed" ? x.amt : 0), 0)) * c.ppy;
  p.yearGross = r2(usual.gross * c.ppy);
  return p;
}

type Inputs = ReturnType<typeof payInputsOf>;

/** A deduction that isn't in gross wages (W1). */
export const offW1 = (x: Pick<PayAdd, "kind" | "w1">): boolean => x.w1 ?? x.kind === "pre";

/**
 * What else was paid for the pay period: the ATO taxes it all together. An ordinary pay looks only for unscheduled
 * ones, because another ordinary one is the pay it takes the place of.
 */
function paidBefore(inp: Inputs, settings: Settings): Payg["before"] {
  const list = (inp.pays ?? []).filter((x) => x.start === settings.start && x.taxable > 0 && (settings.back || x.extra));
  return list.length ? { taxable: r2(list.reduce((s, x) => s + x.taxable, 0)), tax: r2(list.reduce((s, x) => s + x.tax, 0)) } : null;
}
type How = Payg["how"];

/** The flat-rate ways of taxing a pay, most particular first; null when a table is used (or Scale 4). */
function flatRate(e: Employee, inp: Inputs, pay: string, F: PayPeriodCode, taxable: number, sc: TaxScale): { pct: number; drop?: boolean; how: How } | null {
  const how = (method: TaxMethod, short: string, name: string, why: string): How => ({ method, short, name, why });
  if (inp.contractor === "NON") return { pct: 0, how: how("contractor", "Contractor · no tax withheld", "Contractor, not on PAYG withholding", "A contractor who isn't labour hire looks after their own tax, so nothing is withheld.") };
  const t = inp.tax;
  if (t.variation && sc.num !== 4) return { pct: t.variationPct, how: how("variation", `Withholding variation · ${t.variationPct}%`, `Withholding variation, ${t.variationPct}%`, `The ATO approved a withholding variation, so ${t.variationPct}% of the pay is withheld in place of the tax scale.`) };
  if (inp.whm) {
    if (sc.num === 4) return { pct: 45, drop: true, how: how("whm", "Working holiday maker · no TFN, 45%", "Working holiday maker, no TFN", "A working holiday maker with no valid TFN is taxed at 45%.") };
    // what this employer paid them earlier in the same financial year
    const fy = `${+pay.slice(0, 4) - (pay.slice(5, 7) < "07" ? 1 : 0)}-07-01`;
    const before = r2(inp.paid.filter((x) => x.pay >= fy && x.pay < pay).reduce((s, x) => s + x.amt, 0));
    const pct = whmPercent(before);
    return { pct, drop: pct === 45, how: how("whm", `Working holiday maker · ${pct}%`, `Working holiday maker, ${pct}%`, `ATO Schedule 15: ${pct}%, because ${m(before)} was paid to them here earlier this financial year. It is for an employer registered with the ATO for working holiday makers.`) };
  }
  if (sc.num === 4) {
    const limit = UNDER_18_LIMIT[F];
    if (tfnExcuse(e, pay) === "under18" && taxable <= limit) return { pct: 0, how: how("under18", "Under 18 · no tax withheld", "Under 18, no TFN declaration", `Someone under 18 who gave no TFN declaration has no tax taken from a pay of up to ${hfd(limit)}.`) };
    return null;
  }
  if (t.scale === "horticulture") {
    const pct = HORT_PCT[e.resident ? "resident" : "foreign"];
    return { pct, how: how("horticulture", `Horticulture · ${pct}%`, `Horticulture and shearing, ${pct}%`, `ATO Schedule 2: ${pct}% of the pay for a ${e.resident ? "resident" : "foreign resident"} in horticulture or shearing.`) };
  }
  if (t.scale === "actors" && t.scaleDetail === "promo" && tfnCheck(e.tfn).s === "ok") return { pct: PROMO_PCT, how: how("promo", `Performer, promotional · ${PROMO_PCT}%`, `Performer's promotional work, ${PROMO_PCT}%`, `A performer paid for promotional work is taxed at ${PROMO_PCT}% of the payment.`) };
  return null;
}

const WHO: Record<Marital, string> = { single: "single", illness: "illness-separated couple", couple: "couple" };

/** Another schedule's table in place of the scale's own rows; null for the ordinary scales. */
function otherTable(e: Employee, inp: Inputs, pay: string): { how: How; rows: readonly TaxRow[] | null; src: string; missing: string } | null {
  const { scale, scaleDetail } = inp.tax;
  if (!e.resident) return null;
  if (scale === "seniors") {
    const who: Marital = scaleDetail === "couple" || scaleDetail === "illness" ? scaleDetail : "single";
    const t = seniorRows(pay, who, e.medicare || "none");
    return {
      how: { method: "seniors", short: `Seniors · ${WHO[who]}`, name: `Seniors and pensioners, ${WHO[who]}`, why: "ATO Schedule 9: the seniors and pensioners tax offset is already in these rates." },
      rows: t?.rows ?? null, src: t?.src ?? "",
      missing: "Payroll doesn't have the seniors table for this pay day, so their ordinary tax scale is used. Check their tax.",
    };
  }
  if (scale === "actors") {
    const t = actorRows(pay, e.tft);
    return {
      how: { method: "actors", short: "Performer · Schedule 3", name: "Actors, variety artists and other entertainers", why: `ATO Schedule 3, ${e.tft ? "tax-free threshold claimed" : "no tax-free threshold"}, worked out on the week's earnings. No study loan is taken from it.` },
      rows: t?.rows ?? null, src: t?.src ?? "",
      missing: "Payroll doesn't have the performers' table for this pay day, so their ordinary tax scale is used. Check their tax.",
    };
  }
  return null;
}

/** A pay template line's dollars: `of` is the pay, `earnings` what super is worked out on. */
const part = (pct: number, of: number): number => r2((of * pct) / 100);

/**
 * The pay template's deductions, super and reimbursements. `before` come off before tax; `after` (given what is left
 * after tax) are the rest, in the template's order. `sg` is their own super guarantee line, if there is one.
 * A pay with no earnings has only the reimbursements typed into it.
 */
function templateAdds(e: Employee, c: Computation, inp: Inputs, settings: Settings, superBase: number, superOf: (pct: number) => number, superPct: number, room: number): { before: PayAdd[]; after: (afterTax: number) => PayAdd[]; sg: number | null } {
  const once = e.once ?? [];
  // money paid back to them needs no earnings to come out of
  const paid = c.gross > 0;
  if (!paid && !once.some((l) => l.kind === "reimb")) return { before: [], after: () => [], sg: null };
  const before: PayAdd[] = [];
  const later: ((afterTax: number) => PayAdd)[] = [];
  let sg: number | null = null;
  const item = (id: string | undefined) => settings.items?.find((x) => x.id === id);
  const name = (type: string, desc: string) => (desc && desc !== type ? `${type} · ${desc}` : type);
  for (const l of [...(gone(inp.final, settings) ? [] : keptLines(e, inp.lines)), ...once]) {
    // an unscheduled pay has only what is typed into it, and the super worked out on that
    if (settings.back && !once.includes(l) && !(l.kind === "super" && l.calc !== "fixed")) continue;
    if (!paid && l.kind !== "reimb") continue;
    const label = name(l.type, l.desc);
    const own = item(l.item);
    const account = l.account || own?.account;
    const books = { ...(account ? { account } : {}), ...(l.liability ? { liability: l.liability } : {}) };
    if (l.kind === "ded") {
      const isPre = l.item ? !!own?.tax : l.type === PRE_TAX_TYPE;
      const fixed = l.calc === "fixed";
      const opts = { id: l.id, ...books, ...(own?.noSuper ? { noSuper: true } : {}), ...(own?.noW1 !== undefined && own.noW1 !== isPre ? { w1: own.noW1 } : {}) };
      if (isPre) {
        const amt = fixed ? r2(l.value) : part(l.value, c.gross);
        before.push({ ...opts, l: label, kind: "pre", amt, expr: fixed ? "fixed amount, before tax" : `${l.value}% × ${m(c.gross)}, before tax` });
      } else
        later.push((net) => {
          const of = l.calc === "post" ? net : c.gross;
          return { ...opts, l: label, kind: "post", amt: fixed ? r2(l.value) : part(l.value, of), expr: fixed ? "fixed amount" : `${l.value}% × ${m(of)}${l.calc === "post" ? " after tax" : ""}` };
        });
    } else if (l.kind === "reimb") later.push(() => ({ id: l.id, ...books, l: label, kind: "reimb", amt: r2(l.value), expr: "paid back to them, no tax or super" }));
    else if (l.kind === "super") {
      const pct = l.calc === "sg" ? superPct : l.value;
      const amt = l.calc === "fixed" ? r2(l.value) : superOf(pct);
      const expr = l.calc === "fixed" ? "fixed amount" : `${pct}% × ${m(superBase)}`;
      if (l.type === SG_TYPE) sg = r2((sg ?? 0) + amt);
      else if (/^Pre-tax/.test(l.type)) before.push({ id: l.id, ...books, l: label, kind: "pre", amt, fund: true, expr: `${expr}, from their pay before tax` });
      else if (/^Post-tax/.test(l.type)) later.push(() => ({ id: l.id, ...books, l: label, kind: "post", amt, fund: true, expr: `${expr}, from their pay after tax` }));
      else later.push(() => ({ id: l.id, ...books, l: label, kind: "super", amt, fund: true, expr: `${expr}, on top of the pay` }));
    }
  }
  // never more than there is to take it from
  for (const x of before) {
    x.amt = Math.min(x.amt, room);
    room = r2(room - x.amt);
  }
  return { before: before.filter((x) => x.amt > 0), after: (net) => later.map((f) => f(net)), sg };
}

/** Run totals for the summary strip: gross pay (and W1), W2 (PAYG tax), super and net pay. */
export function runTotals(items: ReadonlyArray<{ c: Computation; p: Payg }>): { gross: number; w1: number; tax: number; sup: number; net: number; ote: number } {
  const sum = (f: (x: { c: Computation; p: Payg }) => number) => r2(items.reduce((s, x) => s + f(x), 0));
  return { gross: sum((x) => x.c.gross), w1: sum((x) => x.p.w1), ote: sum((x) => x.p.superBase), tax: sum((x) => x.p.tax), sup: sum((x) => x.p.sup), net: sum((x) => x.p.net) };
}
