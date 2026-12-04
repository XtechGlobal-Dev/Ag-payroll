import type { AllowanceType, AllowKey, BonusType, EmploymentType, HourType, Hours, LineKey, PayFrequency, RateKey, Rates, Settings } from "./types";

/** General Retail Industry Award 2020 defaults, as % of the base hourly rate. */
export const DEFAULT_RATES: Rates = {
  perm: { ord: 100, eve: 125, sat: 125, sun: 150, ph: 225, ot1: 150, ot2: 200, otsun: 200, otph: 250 },
  cas: { ord: 125, eve: 150, sat: 150, sun: 175, ph: 250, ot1: 175, ot2: 225, otsun: 225, otph: 275 },
};

export const RATE_ROWS: ReadonlyArray<readonly [RateKey, string]> = [
  ["ord", "Weekday ordinary"],
  ["eve", "Weekday evening (after 6pm)"],
  ["sat", "Saturday"],
  ["sun", "Sunday"],
  ["ph", "Public holiday worked"],
  ["ot1", "Overtime first 3 hrs (Mon–Sat)"],
  ["ot2", "Overtime after 3 hrs"],
  ["otsun", "Sunday overtime"],
  ["otph", "Public holiday overtime"],
];

export const HOUR_TYPES: readonly HourType[] = [
  { k: "ord", sec: "earn", grp: "Ordinary hours", l: "Weekday ordinary", h: "Mon–Fri 7am–6pm", rk: "ord", g: "work" },
  { k: "eve", sec: "earn", grp: "Penalty rates", l: "Weekday evening", h: "Mon–Fri after 6pm (to 9pm, or 11pm if late trading)", rk: "eve", g: "work" },
  { k: "sat", sec: "earn", grp: "Penalty rates", l: "Saturday", h: "7am–6pm", rk: "sat", g: "work" },
  { k: "sun", sec: "earn", grp: "Penalty rates", l: "Sunday", h: "9am–6pm", rk: "sun", g: "work" },
  { k: "phw", sec: "earn", grp: "Penalty rates", l: "Public holiday worked", h: "Rostered ordinary hours on a public holiday", rk: "ph", g: "work" },
  { k: "ot1", sec: "earn", grp: "Overtime", l: "Overtime, first 3 hrs", h: "Mon–Sat, beyond ordinary hours", rk: "ot1", g: "ot" },
  { k: "ot2", sec: "earn", grp: "Overtime", l: "Overtime, after 3 hrs", h: "Mon–Sat", rk: "ot2", g: "ot" },
  { k: "otsun", sec: "earn", grp: "Overtime", l: "Sunday overtime", h: "One combined rate", rk: "otsun", g: "ot" },
  { k: "otph", sec: "earn", grp: "Overtime", l: "Public holiday overtime", h: "", rk: "otph", g: "ot" },
  { k: "al", sec: "leave", grp: "Paid leave", l: "Annual leave", h: "Leave loading is added automatically", cas: "no", g: "leave" },
  { k: "pl", sec: "leave", grp: "Paid leave", l: "Personal / carer's leave", h: "Sick or carer's leave", cas: "no", g: "leave" },
  { k: "cl", sec: "leave", grp: "Paid leave", l: "Compassionate leave", h: "2 days per occasion", cas: "unpaid", g: "leave" },
  { k: "fdv", sec: "leave", grp: "Paid leave", l: "Special leave (FDV)", h: "Family & domestic violence leave. Never label it FDV on the payslip.", cas: "yes", g: "leave" },
  { k: "lsl", sec: "leave", grp: "Paid leave", l: "Long service leave", h: "State rules apply", cas: "yes", g: "leave" },
  { k: "phnw", sec: "leave", grp: "Paid leave", l: "Public holiday not worked", h: "Rostered day falls on a public holiday", cas: "no", g: "leave" },
  { k: "ul", sec: "leave", grp: "Unpaid leave", l: "Unpaid leave", h: "Leave without pay", g: "unpaid" },
  { k: "ucl", sec: "leave", grp: "Unpaid leave", l: "Unpaid carer's leave", h: "After paid leave runs out", g: "unpaid" },
];

export const HOUR_TYPE_BY_KEY = Object.fromEntries(HOUR_TYPES.map((t) => [t.k, t])) as Record<LineKey, HourType>;

export const emptyHours = (): Hours => Object.fromEntries(HOUR_TYPES.map((t) => [t.k, 0])) as Hours;

/**
 * Example allowance rates (Classic artifact). Award allowances change every 1 July, so check the Fair Work pay guide.
 * Skill and condition allowances count for super; expense allowances don't.
 */
export const ALLOWANCE_TYPES: readonly AllowanceType[] = [
  { k: "lh", l: "Leading hand", u: "applies", rate: 38, per: "week", ote: true, ap: true, h: "Supervises staff. All-purpose: added to the hourly rate (weekly rate ÷ 38)" },
  { k: "fa", l: "First aid", u: "weeks", rate: 16, per: "week", ote: true, h: "Qualified first aider, appointed by the employer" },
  { k: "cold", l: "Cold work", u: "hrs", rate: 0.7, per: "hr", ote: true, h: "Hours worked in cold rooms or freezers" },
  { k: "meal", l: "Overtime meal", u: "time(s)", rate: 23, per: "time", ote: false, h: "Overtime over 1 hr without a day's notice" },
  { k: "laundry", l: "Laundry", u: "shifts", rate: 1.25, per: "shift", cap: 6.25, ote: false, h: "Washes own uniform · max $6.25 a week" },
  { k: "car", l: "Vehicle", u: "km", rate: 0.88, per: "km", ote: false, h: "Own car used for work" },
];

export const ALLOWANCE_BY_KEY = Object.fromEntries(ALLOWANCE_TYPES.map((a) => [a.k, a])) as Record<AllowKey, AllowanceType>;

/** The company's rate for an allowance: its own figure when set, otherwise the default. */
export function allowanceRate(settings: Settings, k: AllowKey): number {
  const own = settings.allowRates?.[k];
  return own != null ? +own : ALLOWANCE_BY_KEY[k].rate;
}

export const BONUS_TYPES: Record<BonusType, { l: string; ote: boolean; w: string }> = {
  perf: { l: "Performance bonus", ote: true, w: "For normal work, so it's OTE (super applies)." },
  comm: { l: "Sales commission", ote: true, w: "Earned in ordinary hours, so it's OTE (super applies)." },
  xmas: { l: "Christmas / one-off bonus", ote: true, w: "Paid for normal work, so it's OTE (super applies)." },
  ot: { l: "Bonus for overtime only", ote: false, w: "Paid only because of overtime, so no super." },
};

export const EMPLOYMENT_TYPE_NAME: Record<EmploymentType, string> = { ft: "Full-time", pt: "Part-time", cas: "Casual" };

export const PAYS_PER_YEAR: Record<PayFrequency, number> = { weekly: 52, fortnightly: 26, monthly: 12 };

export const PAY_FREQUENCIES: readonly PayFrequency[] = ["weekly", "fortnightly", "monthly"];

/** The eight wizard steps each employee goes through, up to tax and net pay. */
export const WIZARD_STEPS: ReadonlyArray<{ t: string; d: string }> = [
  { t: "Employee details", d: "Who they are, how they're employed" },
  { t: "TFN declaration", d: "Tax file number and tax choices" },
  { t: "Super", d: "Where super applies" },
  { t: "Pay rate", d: "Base rate and award rates" },
  { t: "Timesheet", d: "Hours, penalties, overtime" },
  { t: "Leave", d: "Paid, unpaid, loading" },
  { t: "Gross pay", d: "Every line, super split" },
  { t: "Tax & net pay", d: "PAYG, super, net pay" },
];

/** Number of wizard steps (8). */
export const STEP_COUNT = WIZARD_STEPS.length;
