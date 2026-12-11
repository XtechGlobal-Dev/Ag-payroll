# Withholding, beyond Schedule 1

What the pay run takes from pay besides the ordinary tax scales, where each figure was read, and what could not be settled. Written 2026-12-11. The code is `server/payroll/schedules.ts` (tables), `payg.ts` (the rules) and `holidays.ts`; the hand-worked tests are in `tests/pay-inputs.test.ts`.

Every table was read on the Federal Register of Legislation. The ATO's own website refuses automated reading, so it was not used: someone should compare a few pays with the ATO's calculator before the first real one.

## What is used

| What | Source | Rule in Payroll |
|---|---|---|
| Study and training loans | Schedule 8: F2026L00716 (from 1 July 2026), F2025L01016 (24 Sep 2025 to 30 Jun 2026) | Added to the scale's tax. The rows with the threshold are also a foreign resident's. Nothing with no TFN. |
| Seniors and pensioners | Schedule 9, same instruments | Replaces the scale's rows for a resident with a TFN. |
| Performers | Schedule 3, same instruments | Replaces the scale's rows; no study loan on top. Promotional work is 20% (F2018L01119). |
| Horticulture and shearing | Schedule 2 | 13% for a resident, 30% for a foreign resident. |
| Working holiday makers | Schedule 15 | 15% up to $45,000 paid by this employer this financial year, then 30%, 37% and 45%. 45% with no TFN. |
| Withholding variation | the ATO's letter to the employee | That percent of the pay, in place of the scale. |
| Tax offsets | Schedule 1 | 1.9% of the year's offset a week, 3.8% a fortnight, 8.3% a month, to the nearest dollar. |
| Under 18 with no declaration | F2022L01145 | Nothing is withheld from a pay of up to $350 a week, $700 a fortnight or $1,517 a month. |
| Waiting for a TFN | the Taxes tab's date | Counts as quoted for 28 days, then Scale 4. |
| Contractors | the income type on Employment | Labour hire is taxed as an employee. A non-employee has nothing withheld. Super only with a super guarantee line on their pay template. |
| Super's due date | Superannuation Guarantee (Administration) Act 1992, s 6 and s 17A | Seven business days, skipping a day that is a public holiday for the whole of any one state. |

## Not settled

Someone who knows the rules should look at these before they matter on a real pay:

1. **Cents on a variation.** No rule was found, so the result is the nearest dollar.
2. **Working holiday makers** are taxed as if the business is registered with the ATO for them. One that isn't must withhold at the foreign resident rates; Payroll doesn't ask.
3. **Seniors with a Medicare levy exemption, paid before 1 July 2026.** That table was not read. Payroll uses the ordinary scale and says so on step 8.
4. **Performers** are worked out on the week's earnings. Schedule 3 is for people engaged for three or fewer performances a week; Payroll doesn't ask how many.
5. **Melbourne Cup Day and WA's King's Birthday** still count as business days for super, because parts of those states swap them. That gives the earlier, safer due date.
6. **Public holidays in Victoria, the ACT and the NT** were read from second-hand pages. The Friday before the AFL Grand Final is known for 2026 only; 2027's had not been declared. Local days (show days) and part days are left out: a firm adds its own on Payroll settings.

## Still not built

The maximum super contribution base, the Schedule 5 bonus method, limits on untaxed allowances, and Payday Super's 20 days for a first contribution to a new fund (`docs/PHASE3.md`, Part 5).
