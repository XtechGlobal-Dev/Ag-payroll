/**
 * The ATO's other withholding schedules (2026-12-11, user request: the Taxes tab's answers count in the tax).
 * Every figure is from the Taxation Administration (Withholding Schedules) Instrument 2026 (F2026L00716, payments
 * from 1 July 2026) and, for payments from 24 September 2025, its 2025 instrument (F2025L01016), read on the
 * Federal Register of Legislation. Not from memory, and not from a search summary. The report is in
 * docs/research/withholding-schedules.md.
 *
 * A row is `[weekly earnings less than (null = "and over"), a, b]` for y = a × x − b, kept in ten-thousandths like
 * tax-tables.ts. A row of noughts means nothing is withheld.
 */
import type { TaxRow } from "./tax-tables";

type Plain = readonly (readonly [number | null, number, number])[];
const table = (rows: Plain): readonly TaxRow[] => rows.map(([lim, a, b]) => (a === 0 ? ([lim, null, null] as const) : ([lim, Math.round(a * 10000), Math.round(b * 10000)] as const)));

interface Dated<T> {
  from: string;
  to: string | null;
  src: string;
  t: T;
}
const pick = <T>(list: readonly Dated<T>[], pay: string): Dated<T> | null => list.find((x) => pay >= x.from && (x.to === null || pay <= x.to)) ?? null;

/* ---------- Schedule 8: study and training support loans ---------- */

/** The part added to the tax: with the tax-free threshold (or a foreign resident), and without it. */
const STSL: readonly Dated<{ tft: readonly TaxRow[]; none: readonly TaxRow[] }>[] = [
  {
    from: "2026-07-01", to: null, src: "ATO Schedule 8, F2026L00716",
    t: {
      tft: table([[1337, 0, 0], [2494, 0.15, 200.5615], [3577, 0.17, 250.4527], [null, 0.1, 0]]),
      none: table([[987, 0, 0], [2144, 0.15, 148.0615], [2727, 0.17, 190.9527], [null, 0.1, 0]]),
    },
  },
  {
    from: "2025-09-24", to: "2026-06-30", src: "ATO Schedule 8, F2025L01016",
    t: {
      tft: table([[1288, 0, 0], [2403, 0.15, 193.2692], [3447, 0.17, 241.3462], [null, 0.1, 0]]),
      none: table([[938, 0, 0], [2053, 0.15, 140.7692], [2597, 0.17, 181.8462], [null, 0.1, 0]]),
    },
  },
];
export const stslRows = (pay: string, threshold: boolean): { rows: readonly TaxRow[]; src: string } | null => {
  const s = pick(STSL, pay);
  return s ? { rows: threshold ? s.t.tft : s.t.none, src: s.src } : null;
};

/* ---------- Schedule 9: seniors and pensioners ---------- */

export type Marital = "single" | "illness" | "couple";
type Seniors = Record<Marital, readonly TaxRow[]>;
const S9_LEVY: Plain = [[1064, 0.4027, 270.3231], [1282, 0.3227, 185.1923], [2596, 0.32, 181.7319], [3653, 0.39, 363.4627], [null, 0.47, 655.7704]];
const S9_NONE: Plain = [[1282, 0.3027, 185.1923], [2596, 0.3, 181.7308], [3653, 0.37, 363.4615], [null, 0.45, 655.7692]];
const S9_HALF: Plain = [[1185, 0.3027, 185.1923], [1282, 0.3527, 244.4452], [1481, 0.35, 240.9837], [2596, 0.31, 181.7308], [3653, 0.38, 363.4615], [null, 0.46, 655.7692]];
const S9_SINGLE: Plain = [[648, 0, 0], [692, 0.15, 97.2308], [721, 0.275, 183.851]];
const S9_ILL: Plain = [[623, 0, 0], [668, 0.15, 93.5769], [721, 0.275, 177.1514]];
const S9_COUPLE: Plain = [[567, 0, 0], [612, 0.15, 85.1538], [721, 0.275, 161.7091]];
const s9Free = (top: Plain): Seniors => ({
  single: table([...S9_SINGLE, [865, 0.284, 190.3413], [1036, 0.4277, 314.6971], ...top]),
  illness: table([...S9_ILL, [865, 0.284, 183.6418], [982, 0.4277, 307.9976], ...top]),
  couple: table([...S9_COUPLE, [858, 0.284, 168.1995], [865, 0.159, 60.8365], ...top]),
});
const S25_TOP: Plain = [[1282, 0.3227, 180.0385], [2596, 0.32, 176.5769], [3653, 0.39, 358.3077], [null, 0.47, 650.6154]];

const SENIORS: readonly Dated<{ none: Seniors; full: Seniors | null; half: Seniors | null }>[] = [
  {
    from: "2026-07-01", to: null, src: "ATO Schedule 9, F2026L00716",
    t: {
      none: {
        single: table([...S9_SINGLE, [851, 0.284, 190.3413], [865, 0.384, 275.4721], [1036, 0.5277, 399.8279], ...S9_LEVY]),
        illness: table([...S9_ILL, [851, 0.284, 183.6418], [865, 0.384, 268.7726], [982, 0.5277, 393.1284], ...S9_LEVY]),
        couple: table([...S9_COUPLE, [851, 0.284, 168.1995], [858, 0.384, 253.3303], [865, 0.259, 145.9673], ...S9_LEVY]),
      },
      full: s9Free(S9_NONE),
      half: s9Free(S9_HALF),
    },
  },
  {
    // the Medicare exemption tables for these dates were not read, so they are left out rather than guessed
    from: "2024-07-01", to: "2026-06-30", src: "ATO Schedule 9, F2025L01016",
    t: {
      none: {
        single: table([[629, 0, 0], [671, 0.16, 100.7308], [721, 0.285, 184.6707], [790, 0.294, 191.1611], [865, 0.394, 270.1784], [987, 0.5277, 385.8803], [1014, 0.4477, 306.863], ...S25_TOP]),
        illness: table([[606, 0, 0], [648, 0.16, 97.0769], [721, 0.285, 178.1635], [790, 0.294, 184.6538], [865, 0.394, 263.6712], [962, 0.5277, 379.3731], [987, 0.4027, 259.0558], ...S25_TOP]),
        couple: table([[554, 0, 0], [596, 0.16, 88.6538], [721, 0.285, 163.1587], [790, 0.294, 169.649], [842, 0.394, 248.6663], [865, 0.269, 143.3538], [987, 0.4027, 259.0558], ...S25_TOP]),
      },
      full: null,
      half: null,
    },
  },
];
export const seniorRows = (pay: string, who: Marital, medicare: "none" | "full" | "half"): { rows: readonly TaxRow[]; src: string } | null => {
  const s = pick(SENIORS, pay);
  const t = s?.t[medicare];
  return s && t ? { rows: t[who], src: s.src } : null;
};

/* ---------- Schedule 3: actors, variety artists and other entertainers ---------- */

const ACTORS: readonly Dated<{ tft: readonly TaxRow[]; none: readonly TaxRow[] }>[] = [
  {
    from: "2026-07-01", to: null, src: "ATO Schedule 3, F2026L00716",
    t: {
      tft: table([[452, 0, 0], [673, 0.12, 54.3462], [841, 0.2, 108.2135], [901, 0.136, 54.3473], [1081, 0.1432, 60.8377], [1602, 0.2582, 185.1935], [3245, 0.256, 181.7319], [4567, 0.312, 363.4627], [null, 0.376, 655.7704]]),
      none: table([[235, 0.12, 0.12], [463, 0.1667, 11.0185], [644, 0.1432, 0.1066], [1165, 0.2582, 74.1674], [2807, 0.256, 71.6508], [4129, 0.312, 228.8816], [null, 0.376, 493.1893]]),
    },
  },
  {
    from: "2025-07-01", to: "2026-06-30", src: "ATO Schedule 3, F2025L01016",
    t: {
      tft: table([[451, 0, 0], [625, 0.128, 57.8462], [781, 0.208, 107.8462], [901, 0.144, 57.8462], [1081, 0.1512, 64.3365], [1602, 0.2582, 180.0385], [3245, 0.256, 176.5769], [4567, 0.312, 358.3077], [null, 0.376, 650.6154]]),
      none: table([[187, 0.128, 0.128], [463, 0.1694, 7.755], [644, 0.1512, -0.6702], [1165, 0.2582, 68.2367], [2807, 0.256, 65.7202], [4129, 0.312, 222.951], [null, 0.376, 487.2587]]),
    },
  },
];
export const actorRows = (pay: string, threshold: boolean): { rows: readonly TaxRow[]; src: string } | null => {
  const s = pick(ACTORS, pay);
  return s ? { rows: threshold ? s.t.tft : s.t.none, src: s.src } : null;
};
/** Promotional work by a performer who quoted a TFN (F2018L01119): a percent of the payment. */
export const PROMO_PCT = 20;

/* ---------- Flat rates ---------- */

/** Schedule 15, working holiday makers: the rate by what this employer paid them earlier in the financial year. */
export const whmPercent = (paidBefore: number): number => (paidBefore < 45001 ? 15 : paidBefore <= 135000 ? 30 : paidBefore <= 190000 ? 37 : 45);
/** Schedule 2, horticulture and shearing, with a TFN. */
export const HORT_PCT = { resident: 13, foreign: 30 } as const;
/** Someone under 18 who gave no TFN declaration: nothing is withheld up to this much a pay (F2022L01145). */
export const UNDER_18_LIMIT = { W: 350, F: 700, M: 1517 } as const;
/** Schedule 1: a year's tax offset as a percent of it each pay, to the nearest dollar. In tenths of a percent. */
export const OFFSET_FACTOR = { W: 19, F: 38, M: 83 } as const;
/** Waiting for a TFN counts as having given one for this many days (TAA/ITAA 1936 s 202CB). */
export const AWAITING_DAYS = 28;
