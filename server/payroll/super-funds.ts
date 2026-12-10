/**
 * The super funds an employee can pick on their self-onboarding link ("Fund name search"). Payroll has no
 * connection to the ATO's Super Fund Lookup yet, so this is a short list of large APRA funds, each checked on
 * 2026-12-09 against the fund's own page and the ABN register. A fund that isn't listed can't be picked: the
 * employee chooses their employer's default fund instead, or asks the employer.
 */
export interface SuperFund {
  name: string;
  /** 11 digits, no spaces. */
  abn: string;
  /** The Unique Superannuation Identifier contributions are paid to. */
  usi: string;
}

export const SUPER_FUNDS: readonly SuperFund[] = [
  { name: "AustralianSuper", abn: "65714394898", usi: "STA0100AU" },
  { name: "Australian Retirement Trust", abn: "60905115063", usi: "60905115063003" },
  { name: "Aware Super", abn: "53226460365", usi: "53226460365001" },
  { name: "Cbus", abn: "75493363262", usi: "CBU0100AU" },
  { name: "HESTA", abn: "64971749321", usi: "HST0100AU" },
  { name: "Hostplus", abn: "68657495890", usi: "HOS0100AU" },
  { name: "Rest", abn: "62653671394", usi: "RES0103AU" },
  { name: "UniSuper", abn: "91385943850", usi: "91385943850001" },
];

/** "65714394898" → "65 714 394 898". */
export const formatAbnDigits = (abn: string): string => (/^\d{11}$/.test(abn) ? `${abn.slice(0, 2)} ${abn.slice(2, 5)} ${abn.slice(5, 8)} ${abn.slice(8)}` : abn);

/** Funds whose name or USI contains the text typed (any case, spaces ignored). Nothing for an empty search. */
export function searchFunds(q: string): SuperFund[] {
  const t = q.toLowerCase().replace(/\s+/g, "");
  if (!t) return [];
  return SUPER_FUNDS.filter((f) => f.name.toLowerCase().replace(/\s+/g, "").includes(t) || f.usi.toLowerCase().includes(t));
}

export const findFund = (usi: string): SuperFund | undefined => SUPER_FUNDS.find((f) => f.usi === usi);

/** The ABN's check digits: take 1 from the first digit, weight the 11 digits, and the sum divides by 89. */
export function isAbn(raw: string): boolean {
  const d = raw.replace(/\s/g, "");
  if (!/^\d{11}$/.test(d)) return false;
  const w = [10, 1, 3, 5, 7, 9, 11, 13, 15, 17, 19];
  const sum = d.split("").reduce((a, c, i) => a + (Number(c) - (i === 0 ? 1 : 0)) * w[i], 0);
  return sum % 89 === 0;
}
