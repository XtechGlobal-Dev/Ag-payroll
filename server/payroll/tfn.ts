import type { TfnResult } from "./types";

/** ATO check-digit weights for a 9-digit tax file number. */
export const TFN_WEIGHTS = [1, 4, 3, 7, 5, 8, 6, 9, 10] as const;

export const tfnDigits = (raw: string): string => String(raw || "").replace(/\D/g, "");

export function tfnCheck(raw: string): TfnResult {
  const d = tfnDigits(raw);
  if (!d) return { s: "none", l: "Not provided", n: "No TFN quoted: PAYG will be withheld at 47% in the tax step." };
  if (d.length !== 9) return { s: "bad", l: "Must be 9 digits", n: "Check the TFN declaration." };
  const sum = tfnWeightedSum(d);
  return sum % 11 === 0
    ? { s: "ok", l: "Valid format", n: `Check digit passed: weighted sum ${sum} ÷ 11 = ${sum / 11}.` }
    : { s: "bad", l: "Fails check-digit test", n: `Weighted sum ${sum} isn't divisible by 11. Ask the employee to recheck.` };
}

export const tfnWeightedSum = (digits: string): number =>
  digits.split("").reduce((a, c, i) => a + Number(c) * TFN_WEIGHTS[i], 0);

export function maskTfn(raw: string): string {
  const d = tfnDigits(raw);
  return d.length === 9 ? `••• ••• ${d.slice(6)}` : d ? "•••" : "Not provided";
}
