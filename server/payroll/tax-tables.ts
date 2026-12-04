/**
 * ATO PAYG withholding tables (Schedule 1, statement of formulas), as in the Gross Pay Run Classic artifact
 * (version 1796265854-168f). Picked by the payment date.
 *
 * Coefficients are integers so no floating point drift gets into a tax figure: `a` and `b` are in
 * ten-thousandths (3227 = 0.3227, 1851935 = 185.1935). A row is
 * `[weekly earnings less than (whole dollars; null = "and over"), a, b]`; `a === null` means no tax.
 *
 * Payroll addition (user decision 2026-12-04): the figures follow the legislative instruments where the artifact
 * differs. In the 2024–26 table, Scale 3 "3,653 and over" b is 474.0385 and Scale 6 b is 106.4962 ("less than 865")
 * and 222.1981 ("less than 1,053"), as in F2024L00664, F2025L00647 and F2025L01016. Keep them when syncing.
 */

export type TaxScaleCode = "1" | "2" | "3" | "5" | "6";
export type TaxRow = readonly [limit: number | null, a: number | null, b: number | null];

export interface TaxTable {
  /** First payment date the table applies to (yyyy-mm-dd). */
  from: string;
  /** Last payment date, or null when it is the current table. */
  to: string | null;
  name: string;
  src: string;
  /** Scale 4, no TFN quoted: percent of weekly earnings for residents (R) and foreign residents (F). */
  noTfn: { R: number; F: number };
  scales: Record<TaxScaleCode, readonly TaxRow[]>;
}

export const TAX_TABLES: readonly TaxTable[] = [
  {
    from: "2026-07-01",
    to: null,
    name: "Payments from 1 July 2026",
    src: "ATO Schedule 1, legislative instrument F2026L00716",
    noTfn: { R: 47, F: 45 },
    scales: {
      "1": [[188, 1500, 1500], [371, 2084, 110185], [515, 1790, 1066], [932, 3227, 741674], [2246, 3200, 716508], [3303, 3900, 2288816], [null, 4700, 4931893]],
      "2": [[362, null, null], [538, 1500, 543462], [673, 2500, 1082135], [721, 1700, 543473], [865, 1790, 608377], [1282, 3227, 1851935], [2596, 3200, 1817319], [3653, 3900, 3634627], [null, 4700, 6557704]],
      "3": [[2596, 3000, 3000], [3653, 3700, 1817308], [null, 4500, 4740385]],
      "5": [[362, null, null], [721, 1500, 543462], [865, 1590, 608365], [1282, 3027, 1851923], [2596, 3000, 1817308], [3653, 3700, 3634615], [null, 4500, 6557692]],
      "6": [[362, null, null], [721, 1500, 543462], [865, 1590, 608365], [908, 3027, 1851923], [1135, 3527, 2306135], [1282, 3127, 1851923], [2596, 3100, 1817308], [3653, 3800, 3634615], [null, 4600, 6557692]],
    },
  },
  {
    from: "2024-07-01",
    to: "2026-06-30",
    name: "Payments 1 July 2024 – 30 June 2026",
    src: "ATO Schedule 1 (NAT 1004), 1 July 2024",
    noTfn: { R: 47, F: 45 },
    scales: {
      "1": [[150, 1600, 1600], [371, 2117, 77550], [515, 1890, -6702], [932, 3227, 682367], [2246, 3200, 657202], [3303, 3900, 2229510], [null, 4700, 4872587]],
      "2": [[361, null, null], [500, 1600, 578462], [625, 2600, 1078462], [721, 1800, 578462], [865, 1890, 643365], [1282, 3227, 1800385], [2596, 3200, 1765769], [3653, 3900, 3583077], [null, 4700, 6506154]],
      "3": [[2596, 3000, 3000], [3653, 3700, 1817308], [null, 4500, 4740385]],
      "5": [[361, null, null], [721, 1600, 578462], [865, 1690, 643365], [1282, 3027, 1800385], [2596, 3000, 1765769], [3653, 3700, 3583077], [null, 4500, 6506154]],
      "6": [[361, null, null], [721, 1600, 578462], [843, 1690, 643365], [865, 2190, 1064962], [1053, 3527, 2221981], [1282, 3127, 1800385], [2596, 3100, 1765769], [3653, 3800, 3583077], [null, 4600, 6506154]],
    },
  },
];

/** The table for a payment date (yyyy-mm-dd), or null before 1 July 2024. */
export const taxTableFor = (iso: string): TaxTable | null =>
  TAX_TABLES.find((t) => iso >= t.from && (t.to === null || iso <= t.to)) ?? null;

/** A coefficient as the ATO prints it: 3227 → "0.3227", −6702 → "−0.6702". */
export const coef = (n: number): string => (n < 0 ? "−" : "") + (Math.abs(n) / 10000).toFixed(4);

/** Whole dollars with thousands separators: 1546 → "$1,546". */
export const wholeDollars = (n: number): string => "$" + Number(n).toLocaleString("en-AU");

/** Super guarantee percent for a payment date: 12% from 1 July 2025, 11.5% before. */
export const superRateFor = (iso: string): number => (iso >= "2025-07-01" ? 12 : 11.5);

/** Payday Super starts with payments on or after 1 July 2026. */
export const PAYDAY_SUPER_FROM = "2026-07-01";

/**
 * Allowances the ATO says to pay without withholding, by line key. They stay in gross (W1).
 * The artifact leaves the whole amount untaxed; the ATO limits are a pending addition (docs/PHASE3.md, E).
 */
export const NO_WITHHOLDING: Readonly<Record<string, string>> = {
  "al-meal": "overtime meal allowance up to the ATO's reasonable amount",
  "al-car": "car allowance per km up to the ATO's cents-per-km rate",
};
