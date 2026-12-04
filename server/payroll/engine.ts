/**
 * Gross pay engine. Pure functions only: no I/O, no framework code.
 * The rules match the Gross Pay Run Classic prototype exactly (award rates, allowances, bonuses, OTE split, hours checks).
 */
import { ALLOWANCE_TYPES, allowanceRate, BONUS_TYPES, HOUR_TYPES, PAYS_PER_YEAR } from "./award";
import { hours as hf, money as m, r2 } from "./format";
import { tfnCheck } from "./tfn";
import type {
  AllPurpose,
  AppState,
  BaseRow,
  BlankableNumber,
  Check,
  Computation,
  Employee,
  EmployeeStatus,
  HourType,
  PayLine,
  PayRun,
  SalaryCheck,
  Settings,
  StepState,
} from "./types";

const num = (v: BlankableNumber | undefined): number => +(v ?? 0) || 0;

/** Leading hand (all-purpose): weekly rate ÷ 38 added to the hourly rate, whatever the employee's hours. */
export function allPurposeOf(e: Employee, settings: Settings): AllPurpose {
  const on = +(e.allow?.lh || 0) > 0;
  const rate = allowanceRate(settings, "lh");
  return { on, rate, amt: on ? r2(rate / 38) : 0 };
}

/** A year's pay for % of salary bonuses: the salary, or the base rate × 52 × weekly hours (38 when none set). */
export function annualPay(e: Employee, base0: number, hpw: number): number {
  return e.basis === "salary" && e.type !== "cas" ? +e.salary || 0 : r2(base0 * 52 * (hpw || 38));
}

const extraLine = (k: string, l: string, amt: number, ote: boolean, kind: PayLine["kind"], expr: string, why: string): PayLine => ({
  k,
  l,
  h: 0,
  pct: 0,
  rate: 0,
  amt,
  ote,
  kind,
  allowed: true,
  why,
  extra: 0,
  expr,
});

/** One line per bonus with an amount: fixed, % of a year's pay (pro-rated by months), or commission over a threshold. */
export function bonusLines(e: Employee, base0: number, hpw: number): PayLine[] {
  return (e.bons || [])
    .map((b, i) => {
      const T = BONUS_TYPES[b.t] || BONUS_TYPES.perf;
      const mon = Math.min(12, Math.max(0, b.mon === "" || b.mon == null ? 12 : +b.mon));
      let amt: number;
      let expr: string;
      if (b.how === "comm") {
        const over = Math.max(0, num(b.sales) - num(b.thr));
        amt = r2((over * num(b.pct)) / 100);
        expr = `(${m(num(b.sales))} sales − ${m(num(b.thr))} threshold) × ${hf(num(b.pct))}%`;
      } else if (b.how === "pct") {
        const ap = annualPay(e, base0, hpw);
        const full = r2((ap * num(b.pct)) / 100);
        amt = mon < 12 ? r2((full * mon) / 12) : full;
        expr = `${m(ap)} a year × ${hf(num(b.pct))}%` + (mon < 12 ? ` × ${hf(mon)} ÷ 12 months` : "");
      } else {
        const full = r2(num(b.amt));
        amt = mon < 12 ? r2((full * mon) / 12) : full;
        expr = mon < 12 ? `${m(full)} × ${hf(mon)} ÷ 12 months` : "agreed amount";
      }
      return extraLine("bon" + i, T.l, amt, T.ote, "bonus", expr, T.w);
    })
    .filter((L) => L.amt > 0);
}

/** One line per allowance with units (the all-purpose one is in the rate instead). Laundry stops at its weekly cap. */
export function allowanceLines(e: Employee, settings: Settings, weeks: number): PayLine[] {
  const out: PayLine[] = [];
  for (const a of ALLOWANCE_TYPES) {
    if (a.ap) continue;
    const u = Math.max(0, +(e.allow?.[a.k] || 0));
    if (!u) continue;
    const r = allowanceRate(settings, a.k);
    let amt = r2(u * r);
    let expr = `${hf(u)} ${a.u} × ${m(r)}`;
    if (a.cap) {
      const cap = r2(a.cap * weeks);
      if (amt > cap) {
        expr += ` → capped at ${m(a.cap)} × ${hf(weeks)} wks`;
        amt = cap;
      }
    }
    out.push(
      extraLine(
        "al-" + a.k,
        a.l + " allowance",
        amt,
        a.ote,
        "allow",
        expr,
        a.ote ? "Paid for a skill or work condition, so it's OTE." : "Covers a cost or follows overtime, so no super.",
      ),
    );
  }
  return out;
}

export function compute(e: Employee, settings: Settings): Computation {
  const cas = e.type === "cas";
  const R = settings.rates[cas ? "cas" : "perm"];
  const ppy = PAYS_PER_YEAR[settings.freq];
  const weeks = 52 / ppy;
  const hpw = e.type === "ft" ? +e.hpw || 38 : +e.hpw || 0;
  const salaried = e.basis === "salary" && !cas;

  let base: number;
  let baseRows: BaseRow[];
  if (salaried) {
    const salary = +e.salary || 0;
    const wk = r2(salary / 52);
    base = hpw > 0 ? r2(salary / 52 / hpw) : 0;
    baseRows = [
      { label: "Weekly salary", formula: `${m(salary)} ÷ 52`, value: m(wk), why: "Salary is yearly; pay is worked out by the hour." },
      {
        label: "Base hourly rate",
        formula: `${m(salary)} ÷ 52 ÷ ${hpw} hrs`,
        value: m(base),
        why: `${hpw} hrs is ${e.type === "ft" ? "the full-time ordinary week" : "the agreed week"}. Every other rate is built from this.`,
      },
    ];
  } else {
    base = r2(+e.hourly || 0);
    baseRows = [
      {
        label: "Base hourly rate",
        formula: "award classification or contract",
        value: m(base),
        why: cas ? "Casual rates add the 25% loading to this base." : "Must be at or above the award minimum.",
      },
    ];
  }
  const base0 = base;
  const ap = allPurposeOf(e, settings);
  if (ap.on) {
    base = r2(base0 + ap.amt);
    baseRows = baseRows.concat([
      {
        label: "Leading hand (all-purpose)",
        formula: `${m(ap.rate)} a week ÷ 38 hrs`,
        value: "+ " + m(ap.amt),
        why: "All-purpose: added to the rate, so penalties, overtime and leave go up too.",
      },
      { label: "Rate used for every line", formula: `${m(base0)} + ${m(ap.amt)}`, value: m(base), why: "Every other rate is built from this." },
    ]);
  }

  const lines: PayLine[] = [];
  let ordW = 0;
  let paidL = 0;
  let unpaidH = 0;
  let otH = 0;
  HOUR_TYPES.forEach((t: HourType) => {
    const h = Math.max(0, +e.hrs[t.k] || 0);
    let pct: number;
    let ote: boolean;
    let kind: PayLine["kind"] = t.g;
    let allowed = true;
    let why: string;
    if (t.g === "work") {
      pct = R[t.rk!];
      ote = true;
      ordW += h;
      why = cas
        ? t.rk === "ord"
          ? `Casual weekday: base + 25% loading = ${pct}%.`
          : `Casual ${t.l.toLowerCase()} rate: ${pct - 25}% penalty + 25% loading, already combined.`
        : pct > 100
          ? `Penalty rate: ordinary hours at an unsociable time get ${pct}%.`
          : "Ordinary hours at a normal time: 100%.";
    } else if (t.g === "ot") {
      pct = R[t.rk!];
      ote = false;
      otH += h;
      why = `Hours beyond ordinary hours: ${pct}%. Overtime isn't OTE, so no super.`;
    } else if (t.g === "leave") {
      if (cas && t.cas === "no") {
        allowed = false;
        pct = 0;
        ote = false;
        why = "Not available to casuals. The casual loading replaces it.";
      } else if (cas && t.cas === "unpaid") {
        pct = 0;
        ote = false;
        kind = "unpaid";
        unpaidH += h;
        why = "Unpaid for casuals.";
      } else {
        pct = cas ? R.ord : 100;
        ote = true;
        paidL += h;
        why = cas ? "Paid at the casual's full rate (incl. loading)." : "Paid at the base rate. Paid leave counts as ordinary hours (OTE).";
      }
    } else {
      pct = 0;
      ote = false;
      unpaidH += h;
      why = "No pay, so no super. Leave doesn't build up during it.";
    }
    const rate = r2((base * pct) / 100);
    const amt = r2(h * rate);
    const extra = t.g === "work" && pct > 100 ? r2(h * (rate - base)) : 0;
    lines.push({
      k: t.k,
      l: t.l,
      h,
      pct,
      rate,
      amt,
      ote,
      kind,
      allowed,
      why,
      extra,
      expr: `${hf(h)} hrs × ${m(rate)}${pct > 0 && pct !== 100 ? ` (${pct}%)` : ""}`,
    });
  });

  const al = lines.find((x) => x.k === "al")!;
  let loading: PayLine | null = null;
  if (!cas && e.loadOn && al.h > 0) {
    const p = +e.loadPct || 0;
    loading = {
      k: "load",
      l: `Annual leave loading ${p}%`,
      h: 0,
      pct: 0,
      rate: 0,
      amt: r2((al.amt * p) / 100),
      ote: true,
      kind: "load",
      allowed: true,
      extra: 0,
      expr: `${m(al.amt)} × ${p}%`,
      why: "Added to annual leave. Counts as OTE unless it only makes up for lost overtime.",
    };
  }
  const bonuses = bonusLines(e, base0, hpw);
  const allows = allowanceLines(e, settings, weeks);
  const extras = bonuses.concat(allows);
  const lhPaid = ap.on ? r2(lines.filter((L) => L.h > 0 && L.pct > 0).reduce((s, L) => s + (L.h * ap.amt * L.pct) / 100, 0)) : 0;

  const all = lines
    .filter((x) => x.h > 0)
    .concat(loading ? [loading] : [])
    .concat(extras);
  const gross = r2(all.reduce((s, x) => s + x.amt, 0));
  const ote = r2(all.filter((x) => x.ote).reduce((s, x) => s + x.amt, 0));
  const nonOte = r2(gross - ote);
  const expected = cas ? null : r2(hpw * weeks);
  const counted = r2(ordW + paidL + unpaidH);

  const checks: Check[] = [];
  if (cas) checks.push({ t: "info", m: `Casual: pay the ${hf(ordW)} hrs worked. Each shift must be at least 3 hrs (minimum engagement).` });
  else if (hpw <= 0) checks.push({ t: "bad", m: "Set the ordinary hours per week." });
  else {
    const exp = expected as number;
    const d = r2(counted - exp);
    if (Math.abs(d) < 0.01) checks.push({ t: "ok", m: `Ordinary hours match: ${hf(counted)} of ${hf(exp)} hrs.` });
    else if (d > 0)
      checks.push({
        t: "warn",
        m: `${hf(d)} hrs above the ${hf(exp)} ordinary hours. ${
          e.type === "pt" ? "Part-time hours beyond the agreed hours are overtime (cl. 10.8)." : "Unless an averaging arrangement applies, enter them as overtime."
        }`,
      });
    else checks.push({ t: "warn", m: `${hf(-d)} hrs short of ${hf(exp)}. Record the missing time as unpaid leave, or check the timesheet.` });
  }
  if (base <= 0) checks.push({ t: "bad", m: "Base rate is $0. Enter a salary or hourly rate." });

  // The salary check compares against the salary itself, so it uses the rate before the all-purpose allowance.
  let sal: SalaryCheck | null = null;
  if (salaried && hpw > 0) {
    const per = r2((+e.salary || 0) / ppy);
    const bh = r2(ordW + paidL);
    const atBase = r2(bh * base0);
    const ded = r2(unpaidH * base0);
    const exp = r2(per - ded);
    sal = { per, bh, atBase, ded, exp, diff: r2(atBase - exp), ok: Math.abs(atBase - exp) <= Math.max(0.5, per * 0.001) };
  }

  return {
    base0,
    base,
    ap,
    baseRows,
    hpw,
    ppy,
    weeks,
    salaried,
    lines,
    all,
    loading,
    bonuses,
    allows,
    extras,
    lhPaid,
    gross,
    ote,
    nonOte,
    expected,
    counted,
    ordW,
    paidL,
    unpaidH,
    otH,
    checks,
    sal,
    cas,
  };
}

export const statusOf = (c: Computation): EmployeeStatus =>
  c.checks.some((x) => x.t === "bad") ? "bad" : c.checks.some((x) => x.t === "warn") ? "warn" : "ok";

export function issuesFor(e: Employee, c: Computation): string[] {
  const out: string[] = [];
  const t = tfnCheck(e.tfn);
  c.checks.filter((x) => x.t === "warn" || x.t === "bad").forEach((x) => out.push(x.m));
  if (t.s === "bad") out.push(`TFN ${t.l.toLowerCase()}.`);
  if (t.s === "none") out.push("No TFN provided (47% withholding in the tax step).");
  return out;
}

export const employeeState = (e: Employee, c: Computation): EmployeeStatus =>
  issuesFor(e, c).length ? (statusOf(c) === "bad" || tfnCheck(e.tfn).s === "bad" ? "bad" : "warn") : "ok";

/** Status of the eight wizard steps for one employee. */
export function stepStates(e: Employee, c: Computation, run: PayRun | null): StepState[] {
  const t = tfnCheck(e.tfn);
  const conf = !!(run && run.confirmed[e.id]);
  const hasEarn = c.lines.some((L) => (L.kind === "work" || L.kind === "ot") && L.h > 0) || c.extras.length > 0;
  return [
    e.name && e.cls ? "done" : "todo",
    t.s === "ok" ? "done" : "warn",
    "done",
    c.base > 0 && (c.cas || c.hpw > 0) ? "done" : "todo",
    hasEarn || c.paidL > 0 ? "done" : "todo",
    c.cas ? (c.all.length ? "done" : "todo") : statusOf(c) === "ok" ? "done" : "warn",
    c.gross > 0 ? "done" : "todo",
    conf ? "done" : t.s === "ok" ? "todo" : "warn",
  ];
}

export const doneCount = (s: StepState[]): number => s.filter((x) => x === "done").length;

/** Lines the employee has hours on, or has added to their timesheet. */
export function visibleTypes(e: Employee): HourType[] {
  const shown = new Set(e.shown || []);
  return HOUR_TYPES.filter((t) => (+e.hrs[t.k] || 0) > 0 || shown.has(t.k));
}

export const runEmployees = (s: AppState): Employee[] => (s.run ? s.emps.filter((e) => s.run!.ids.includes(e.id)) : []);

/** Employees counted in the totals: the pay run's, or everyone ticked to include. */
export const listEmployees = (s: AppState): Employee[] => (s.run ? runEmployees(s) : s.emps.filter((e) => e.inc !== false));

export const sumAmounts = (lines: PayLine[]): number => r2(lines.reduce((s, x) => s + x.amt, 0));
