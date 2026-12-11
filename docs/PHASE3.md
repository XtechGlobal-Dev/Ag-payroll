# Phase 3: PAYG tax, super and net pay, in the artifact's layout

> **Status:** planned and built on 2026-12-03; it follows the roadmap in `docs/PLAN.md` (phase 3: PAYG withholding and super).
> - Typecheck, the tests (with `tests/payg.test.ts`) and the build pass, and a server render of the pay run screens shows the Part 4 figures.
> - Not yet clicked through in a browser.
> - The [ATO check](#ato-check-2026-12-03) findings were decided on 2026-12-04: Payroll follows the instruments.

## Decisions (user, 2026-12-03)

1. **Scope covers every phase.** The work no longer stops at M4. Every phase in the roadmap is in scope, and each one gets its own plan; this is phase 3's.
   - Outside APIs that haven't arrived yet go behind connectors with manual stand-ins (see `docs/PLAN.md`, "Roadmap after setup").
   - Phase 3 needs no outside API.
2. **Build only what the artifact has.** Rules the artifact leaves out are listed under [Pending additions](#part-5-pending-additions-not-built-in-phase-3), with where each one would fit. The user will add them later; don't build them without being asked.
3. **The layout follows the artifact after sign-in, and the theme stays Accountant Genie's** (colours, fonts, logo). This replaces "Classic's older page layout is not ported" (2026-12-02).

## Source

The "Gross Pay Run Classic" artifact, version **`1796265854-168f`**. The last version ported was `1796181873-d363`. The new version adds the following:

- **Step 8, "Tax & net pay"** (the wizard goes from 7 steps to 8):
  - PAYG tax worked out with the ATO's Schedule 1 formulas, for two tax tables:
    - 1 July 2024 to 30 June 2026 (NAT 1004).
    - From 1 July 2026 (legislative instrument F2026L00716).
  - Super at 12% of OTE, paid on top of the pay, with its due date.
  - Net pay.
- **Step 2:** a "Medicare levy exemption" field, and a block showing which tax scale (1 to 6) the declaration gives.
- **Step 7:** it no longer confirms. Confirming moves to step 8, and the buttons now say "Confirm pay…" instead of "Confirm gross…".
- **Pay runs page:**
  - The summary strip shows Period, Payment date, Status, Super 12% (on top), Gross wages (W1), PAYG tax (W2) and Net pay.
  - The employees table gains Tax scale, PAYG tax and Net pay columns.
  - The buttons are "Confirm pay run" and "Pay run confirmed ✓".
- **Side panel:**
  - The totals show four figures: Gross pay, Super base, PAYG tax and Net pay.
  - The calculation view gains steps 6 to 8 with a breakdown of the formula.
  - The flow view replaces the locked "8. Super & PAYG tax" with a real step 8.
- **Footer:** now cites the ATO sources.

---

## Part 1: The artifact's layout with Accountant Genie's theme

The artifact's structure and class names are copied one to one. Every colour, radius, shadow and font comes from Accountant Genie's tokens at the top of `src/app/globals.css`.

### Shell (every signed-in page)

| Artifact | Payroll |
|---|---|
| `.topbar`: blue bar, 60 px, sticky | Same bar, on Accountant Genie's navy (`--nav` → `--side-bg` #0b1739). The active tab uses the accent (`--blue-darker` → `--brand`). |
| `.brand`: "p paysmith" | Accountant Genie logo (`public/images/logo-full-dark.png`, the one already used on navy) and "Payroll". Links to `/`. |
| `.org-btn`: "Harbour Lane Homewares ▾" | The business switcher. It shows the open business and opens a menu with the firm's businesses (from the `organisations` cache), "All businesses" (`/`) and, for staff, "Admin". On the firm home and admin pages it reads "Choose a business ▾". |
| `.mainnav`: Home · Employees · Payroll · Reporting | Shown only when a business is open: Home → `/o/[id]` (dashboard), Employees → `/o/[id]/employees`, Payroll → `/o/[id]/pay-runs`. Reporting stays visible but disabled, tagged "Soon", until a later phase gives it a page. |
| `.demo-banner` | Kept, with Payroll's own text (the sidebar note today says "Learning prototype · demo payroll data"). The artifact's "saved in this browser only" line isn't true here, so it isn't copied. |
| Not in the artifact | Right-hand side of the bar: "← Accountant Genie" (from `NEXT_PUBLIC_AG_URL`), the alerts bell, a "View only" badge when it applies, and the user menu with Sign out. The bar includes `SessionWatch`. |

### Pay run screen (`/o/[id]/pay-runs`)

The screen follows the artifact top to bottom:
- **Page header** (`.page-header`): crumbs, an h1 with the status badge, the sub line, and the actions (Reset sample data, Generate pay run).
- **Run stages and summary strip** (`.summary-strip.s7`).
- **Notice** (`.notice-amber` / `.notice-blue`).
- **Employees card** with the table.
- **Docked Calculation & flow panel** (`.drawer`) on the right, with drag and collapse behaviour unchanged.
- **Wizard:** `.scale` with 8 steps and the sticky `.wizfoot`.

This screen replaces some of what's there today:
- The KPI cards (`KpiStrip`, `.kpis`).
- The context bar (`.ctxbar`): its business name and firm note move into the switcher and the page sub line.
- The card layout rule for pay run screens (`.paywork`, the header card from `.phead`).

### Pages the artifact doesn't have

These keep their content but sit in the artifact's frame (top bar, then `.page-header`, then `.container` of cards):
- The firm home `/` (business list).
- `/admin`.
- The business dashboard `/o/[id]` (the Home tab).
- The Employees page.

### Removed

- `src/components/shell/Sidebar.tsx`, `KpiStrip.tsx`, the `.shell`/`.side`/`.snav`/`.kpis` CSS, and `.ctxbar`.
- `AppShell.tsx` becomes the top bar plus the page. `PayrollApp.tsx` uses the same bar.

### Theme mapping (artifact token → Accountant Genie token)

| Artifact | Payroll |
|---|---|
| `--nav` | `--side-bg` (navy) |
| `--blue`, `--blue-dark`, `--blue-darker`, `--blue-light` | `--brand`, `--brand-dark`, `--brand-darker`, `--brand-soft` (already mapped) |
| `--radius: 8px` | Accountant Genie's `--radius` (12px) |
| Inter | Plus Jakarta Sans for text, Geist for figures (`.num`) |
| `--green/--amber/--red` and their `-bg` versions | Accountant Genie's values (already in `globals.css`) |

---

## Part 2: Step 8 rules (`server/payroll/`, pure)

Two new files hold the rules: `tax-tables.ts` (data) and `payg.ts` (rules). Both are pure, like `engine.ts`. The rules copy the artifact exactly, including how it does its arithmetic:
- Amounts are in whole cents.
- The coefficients `a` and `b` are integers in ten-thousandths (0.3227 is stored as 3227).
- This keeps floating-point drift out of the figures.

### Tax tables (`tax-tables.ts`)

There are two tables, chosen by **payment date** (`settings.pay`):

| From | To | Source | No TFN |
|---|---|---|---|
| 1 July 2024 | 30 June 2026 | ATO Schedule 1, NAT 1004 | 47% resident, 45% foreign |
| 1 July 2026 | open | ATO Schedule 1, F2026L00716 | 47% resident, 45% foreign |

- Each table holds scales 1, 2, 3, 5 and 6 as rows of `[weekly earnings less than, a, b]`. The last row's limit is null ("and over"). An `a` of null means no tax.
- A payment date before 1 July 2024 has no table. In that case step 8 says "Choose a payment date on or after 1 July 2024" and the tax isn't worked out (`ok: false`).

### Tax scale (`taxScaleFor`), from the step 2 declaration

The checks run in this order:

| Condition | Scale |
|---|---|
| TFN missing or fails the check-digit test | **4**: 47% resident, 45% foreign. Any Medicare exemption is ignored. |
| Foreign resident | **3**. A tax-free threshold claim is ignored. |
| Threshold claimed, full Medicare levy exemption | **5** |
| Threshold claimed, half Medicare levy exemption | **6** |
| Threshold claimed | **2** |
| Threshold not claimed | **1**. A Medicare exemption doesn't apply without the threshold. |

Each result carries `code`, `num`, `short`, `name` and `why`, the texts the screens show.

### PAYG (`payg(e, c, settings)`)

1. **Taxable pay** = gross − overtime meal allowance (`al-meal`) − vehicle allowance (`al-car`). The ATO says no tax is withheld on these two. They stay in gross (W1).
2. **Weekly earnings, cents dropped:**
   - Weekly pay: the pay itself.
   - Fortnightly: pay ÷ 2.
   - Monthly: if the pay ends in 33 cents, add 1 cent first. Then multiply by 3 ÷ 13.
3. **Weekly tax:**
   - Scale 4: rate × the pay's own earnings, with cents ignored in the earnings and in the result. No weekly conversion. This is a Payroll addition (2026-12-04); the artifact goes through weekly earnings.
   - Other scales: x = weekly earnings + 99 cents. Find the first row whose limit is above the weekly earnings, then work out y = a × x − b and round to the nearest dollar, never below 0. Under the first row's limit there is no tax.
4. **Back to the pay period:**
   - Weekly: unchanged.
   - Fortnightly: × 2.
   - Monthly: × 13 ÷ 3, rounded to the nearest dollar.

### Super

- **Rate:** 12% for payment dates from 1 July 2025, and 11.5% before that.
- **Amount:** OTE × rate, rounded half up to the cent. It's paid on top of the pay and doesn't come out of it.
- **Due date:**
  - Payment dates from 1 July 2026 (Payday Super): 7 business days after the payment date, skipping weekends.
  - Payment dates before that: the 28th of the month after the quarter. If that falls on a Saturday or Sunday, it moves to the next Monday.

### Net pay and the run's totals

- **Net pay** = gross − PAYG tax. Cost to the employer = gross + super. The tax as a share of gross and the "if every pay this year were like this one" figures are copied from the artifact.
- **Run totals** for the summary strip: W1 = Σ gross, W2 = Σ PAYG tax, super = Σ super, net = Σ net.
- **Notes shown, not worked out:**
  - With HELP on, the screen says "extra tax for the loan (Schedule 8) isn't added yet".
  - With a bonus in the pay, it says "the bonus is taxed with the pay; Schedule 5 isn't used".

### Data changes (`types.ts`, `state.ts`, `award.ts`)

- **`Employee.medicare`:** `"none" | "full" | "half"`, default `"none"`. `upgradeState` adds `"none"` to saved employees that lack it, and new employees get it too. No sample data is added to saved documents.
- **Steps:** `WIZARD_STEPS` gains step 8, "Tax & net pay" ("PAYG, super, net pay"). Step 7's description becomes "Every line, super split".
- **Step states:**
  - Step 7 is done when gross > 0.
  - Step 8 is done when the employee is confirmed. It shows a warning when the TFN isn't valid, and "to do" otherwise.
- **Run status:** the stored value stays `"gross"` so saved runs still load. Only its label changes, to "Confirmed".

---

## Part 3: Step 8 screens (`src/`)

| Where | Change |
|---|---|
| Step 2 `StepTfn.tsx` | "Medicare levy exemption" select (None / Full / Half, with the artifact's hint). A "Tax scale from this declaration" block (`.scl` grid) under the check-digit test, which updates as fields change. |
| Step 7 `StepGross.tsx` | The intro sends the person on to step 8. The confirm action moves to step 8. |
| **New** step 8 `StepTax.tsx` | Two columns (`.two-col`). On the left, "How {name}'s tax is worked out" (`.tstep` 1–6: scale, taxable pay, weekly earnings, the `.ratetbl` row with the hit highlighted, `y = a × x − b` in `.fx`, back to the period). On the right, "Payslip": gross, PAYG, net, tax share, super and its due date, employer cost, the yearly figures, and the HELP and bonus notes. Then `.slipsum`, the issues notice, and the "Pay run: tax for each employee" table. |
| Wizard | Eight steps in `.scale`. On the last step the footer says "Confirm pay & next employee ({first name}) ›" or "Confirm pay & finish pay run ›". |
| Runs page | `.summary-strip.s7`. The table gains Tax scale, PAYG tax and Net pay columns with totals. The notice text and buttons change as listed under Source. |
| Side panel | Totals show four figures (`.pane-totals.p4`). `CalcView` gets steps 6 to 8 (`taxCalcSteps`, with `formulaBox` in `.fxb`). In `FlowView`, step 3's note gives the super amount, step 7 loses "Confirmed", step 8 is new, and the locked entry is removed. |
| Footer | The artifact's text, including the ATO sources. |
| Dashboard `CompanyDashboard.tsx` (Payroll's own) | The "Next step: PAYG tax" placeholder becomes the run's PAYG tax (W2) and net pay. |
| Placeholders | The "next module" texts in `CalcView`, `FlowView`, `StepSuper`, `KpiStrip` and `tfn.ts` are replaced by the artifact's texts. |

The rules already added on top of the artifact still apply: leave balancing, the flow accordion, Active employees, the Employees page, and new businesses starting with no employees.

---

## Part 4: Tests

### Hand-worked: the sample run (`tests/payg.test.ts`)

The run is fortnightly, 16 to 29 November 2026, paid 2 December 2026, so the 1 July 2026 table applies. These figures also match the artifact's own screen.

| | Mia Chen | Leo Park | Zara Ali | Priya Shah |
|---|---|---|---|---|
| Scale | 2 (valid TFN, threshold) | 2 (valid TFN, threshold) | 4, resident (no TFN) | 4, resident (TFN fails check digit) |
| Gross | $3,160.30 | $1,885.00 | $1,425.00 | $2,108.00 |
| Less untaxed allowances | meal $23.00 + vehicle 50 km × $0.88 = $44.00 | – | – | – |
| Taxable pay | $3,093.30 | $1,885.00 | $1,425.00 | $2,108.00 |
| Weekly (Scale 4: the pay), cents dropped | $1,546 | $942 | $1,425 (the fortnight's pay) | $2,108 (the fortnight's pay) |
| Formula | x = 1,546.99, row < $2,596: a 0.3200, b 181.7319 → y = 313.3049 | x = 942.99, row < $1,282: a 0.3227, b 185.1935 → y = 119.1094 | 47% × 1,425 = 669.75 | 47% × 2,108 = 990.76 |
| Weekly tax | $313 | $119 | – | – |
| **PAYG tax** (Scale 2: weekly × 2; Scale 4: cents dropped) | **$626** | **$238** | **$669** | **$990** |
| **Net pay** | **$2,534.30** | **$1,647.00** | **$756.00** | **$1,118.00** |
| OTE | $2,872.80 | $1,885.00 | $1,425.00 | $2,108.00 |
| **Super 12%** | **$344.74** | **$226.20** | **$171.00** | **$252.96** |

- **Run totals:** W1 $8,578.30, W2 $2,523.00, super $994.90, net pay $6,055.30. "New employee" has $0 of everything.
- The artifact shows Zara at $668 (W2 $2,522.00, net $6,056.30), because it goes through weekly earnings. See the ATO check.
- **Super due:** the pay date, Wednesday 2 December 2026, plus 7 business days is **Friday 11 December 2026**.

### Edge cases (each worked by hand before it goes in)

- One figure each for scales 1, 3, 5 and 6, and for scale 4 with a foreign resident (45%).
- Weekly earnings under the first row (no tax).
- Weekly and monthly pay. Monthly includes the 33 cent rule and the × 13 ÷ 3 rounding.
- The table switch on 30 June 2026 versus 1 July 2026, and a payment date before 1 July 2024 (`ok: false`).
- Super at 11.5% before 1 July 2025, and rounding half up at exactly half a cent.
- The quarterly due date, e.g. paid 15 May 2026 → due Tuesday 28 July 2026, plus a quarter whose 28th falls on a weekend.
- `upgradeState` adds `medicare: "none"` and touches nothing else.
- Leading-hand and allowance figures in `tests/extras.test.ts` and `tests/gross.test.ts` stay unchanged, because gross pay doesn't change.

### Check against the ATO before porting

- Compare both tables cell by cell with the ATO's published Schedule 1 (NAT 1004 and F2026L00716).
- Check a handful of figures in the ATO's Tax withheld calculator.
- If a value differs from the ATO, stop and tell the user. Don't silently change the artifact's numbers.

---

## Part 5: Pending additions (not built in phase 3)

The artifact leaves these out. They are kept here so they can be added later as Payroll additions (like leave balancing), or picked up if the artifact adds them first.

**Built on 2026-12-11** (user request: "saved but the pay run ignores it: fix all"): **A** salary sacrifice, as a pay template super line; **C** study loans; **F** public holidays in the super due date. See `docs/research/withholding-schedules.md`. **B, D, E and G are still pending**; don't build them unprompted.

### Where each one fits in the flow

`●` marks what phase 3 builds from the artifact. `○` marks a pending addition, with its letter from the list below.

```
One employee, one pay

● Steps 1–6   hours, rates, leave, allowances, bonuses
      │
● Step 7      Gross pay (W1) ─────────────────────────┐
      │                                               │ OTE (super base)
○ [A]  less salary sacrifice (pre-tax)                │   ○ [A] sacrificed OTE still counts
● Step 8 ①    less untaxed allowances (meal, vehicle) │
      │       ○ [E] only up to the ATO's limits       │
      ▼                                               │
      Taxable pay                                     │
● Step 2 → ②  Tax scale 1–6                           │
● Step 8 ③–⑥  Schedule 1: weekly x → y = a·x − b      │
      │       ○ [B] bonus taxed by Schedule 5 instead │
      │       ○ [C] + study loan extra (Schedule 8)   │
      ▼                                               ▼
● Net pay = gross − PAYG                      ● Super = 12% × OTE, paid on top
      ○ [A][C] − salary sacrifice − STSL            ○ [D] capped at the max contribution base
                                                    ● due 7 business days after payday
                                                    ○ [F] skipping public holidays too
      │                                               │
      └──── run totals: W1 · W2 · super · net ────────┘
               → phase 4 (history, YTD) → phase 5 (journal) → phase 6 (super) → phase 7 (STP)
```

### The list

| | Addition | What it changes | Where it fits | Data and code | Later phases that need it |
|---|---|---|---|---|---|
| **A** | **Salary sacrifice** (to super) | Lowers taxable pay and net pay. Super stays 12% of OTE *before* the sacrifice, because sacrificed amounts can't reduce the super base or count towards it. The sacrificed amount goes to the fund on top. | Entered on step 3 (Super). Shown on step 8 ② "Less: salary sacrifice" and on the payslip. | `Employee.sacrifice` (amount per pay). `payg.ts` taxable pay and super. `StepSuper`, `StepTax`, `CalcView`, `FlowView`. | 5 (journal lines), 6 (paid with super), 7 (reported separately in STP). |
| **B** | **Bonus tax method** (Schedule 5) | Taxes a bonus by spreading it over the periods it relates to, instead of adding it to this pay (which over-withholds). Optional under ATO rules. | Chosen per bonus on step 5. Worked out on step 8 as a second block after ③–⑥. | `Bonus.taxMethod: "with-pay" \| "schedule5"`. `payg.ts` splits regular pay and the bonus. `Extras.tsx`, `StepTax`. | 7 (bonus reported as its own STP type). |
| **C** | **HELP / study loan** (STSL, Schedule 8) | Adds an extra amount to the withholding for anyone with a study loan. Without it, these employees are under-withheld. | The flag is already on step 2 (`help`). Step 8 gains "+ study loan" after ⑥. W2 and net pay include it. | Schedule 8 tables in `tax-tables.ts` by payment date, like Schedule 1. `payg.ts`, `StepTax`. | 5 (W2), 7 (STP). |
| **D** | **Maximum super contribution base** | Stops super at the ATO's earnings cap for high earners. | Step 8 super line and step 3. | The cap per year in `tax-tables.ts`. Needs **year-to-date or quarter-to-date OTE, so it waits for phase 4** (pay run history). Confirm how Payday Super applies the cap. | 4 (YTD), 6. |
| **E** | **Limits on untaxed allowances** | The artifact leaves the *whole* overtime meal and vehicle allowance untaxed. The ATO only allows that up to its reasonable amount (meal) and cents-per-km rate (vehicle), so anything over should be taxed. | Step 8 ② (taxable pay). | ATO limits per year in `tax-tables.ts`. `payg.ts`. Also check with the tax advisor whether these allowances belong in W1. | 7 (allowance types in STP). |
| **F** | **Public holidays in the super due date** | Business days skip weekends only. | Step 8 super due date. | A holiday calendar by state (the business's state comes from Accountant Genie). `payg.ts`. | 6 (super payments). |
| **G** | **First contribution to a new fund** (Payday Super) | The Act allows 20 business days, not 7, for the first contribution for an employee to a particular fund. The artifact always shows 7. | Step 8 super due date. | Needs to know whether this employee's fund has had a contribution before, so it waits for phase 4 (pay run history). `payg.ts`. | 6 (super payments). |

---

## ATO check (2026-12-03)

The tables were compared cell by cell with the legislative instruments on the Federal Register of Legislation. The ATO's own website blocks automated reading, so it wasn't used.
- **The 1 July 2026 table matches** F2026L00716 in every cell (scales 1, 2, 3, 5, 6 and no TFN). The sample run's figures stand.
- **The 2024–26 table has three wrong `b` cells.** The instrument figures were read the same in F2024L00664, F2025L00647 and F2025L01016:
  - Scale 3, "$3,653 and over": ours 473.9615, the instrument's **474.0385**.
  - Scale 6, "less than $865": ours 106.4577, the instrument's **106.4962**.
  - Scale 6, "less than $1,053": ours 222.1596, the instrument's **222.1981**.
  - The effect is $1 too much tax on some weekly earnings, for payment dates before 1 July 2026 only. For example, Scale 6 on $862 a week gives $83 instead of $82.
- **No TFN (Scale 4) is rounded differently.** The instrument applies 47% (45% foreign) to the pay's own earnings, ignoring cents in the earnings and in the result. The artifact converts to weekly earnings first, then doubles (fortnightly) or × 13 ÷ 3 (monthly).
  - The two can differ by $1. Zara's fortnightly $1,425: 47% × $1,425 = $669.75 → **$669**, against the artifact's 47% × $712 = $334 × 2 = **$668**.
  - Priya's $990 is the same either way.
- **Confirmed:**
  - Weekly x = whole dollars + 99 cents, and rounding to the nearest dollar (50 cents up).
  - Fortnightly halving, then doubling the *rounded* weekly amount.
  - The monthly 33-cent rule and × 13 ÷ 3 to the nearest dollar.
  - Super 12% from 1 July 2025 (SGAA s19).
  - Payday Super's 7 business days (Treasury Laws Amendment (Payday Superannuation) Act 2025).

**Decided 2026-12-04 (user): follow the instruments.** This is a Payroll addition, kept when syncing:
- The three cells hold the instrument figures (`tax-tables.ts`).
- Scale 4 applies the rate to the pay's own earnings (`payg.ts`).
- Tests cover both (`tests/payg.test.ts`).
- If the artifact is corrected later, a sync changes nothing here.

## Order of work

1. **Check the tax tables** against the ATO (Part 4).
2. **Rules:**
   - Add `tax-tables.ts`, `payg.ts`, `Employee.medicare`, the new step list and states, and the `upgradeState` change.
   - Write `tests/payg.test.ts`.
   - `npm test` must pass before any screen work.
3. **Layout (Part 1):**
   - Build the top bar, business switcher and tabs, and the page header frame. Map the CSS tokens.
   - Remove the sidebar and KPI cards.
   - Every existing page moves into the new frame.
4. **Step 8 screens (Part 3)**, plus the step 2 and step 7 changes, the runs page, the side panel, the footer and the dashboard.
5. **Sync bookkeeping:**
   - Replace `reference/artifact-latest.html` with `1796265854-168f`.
   - Add a row to `reference/SYNC.md`.
   - Update CLAUDE.md:
     - The Theme section: the layout is now the artifact's.
     - The step 8 rules.
     - `Employee.medicare`.
     - A pointer to this file's pending additions.

## Verification

- **Checks:** `npm run typecheck`, `npm test` and `npm run build`.
- **In the browser** (Accountant Genie on :3000, Payroll on :3001):
  1. Sign in through Accountant Genie. Payroll opens with the top bar, business switcher and tabs, and no sidebar. The colours are Accountant Genie's.
  2. Switch business from the switcher, then go to Home, Employees and Payroll from the tabs.
  3. Reset sample data and open the run. The summary strip, table and side panel show the figures in Part 4: W1 $8,578.30, W2 $2,523.00, super $994.90, net $6,055.30.
  4. Leo's step 8 shows Scale 2, x = 942.99, the hit row a 0.3227 / b 185.1935, $119 a week, $238 tax and $1,647.00 net. Super is due Friday 11 December 2026.
  5. Fix Priya's TFN in step 2. The scale block moves to Scale 2 and her tax drops from $990.
  6. Set a Medicare exemption with the threshold claimed: Scale 5 or 6. Without the threshold: no change.
  7. Change the payment date to 30 June 2026 and then to before 1 July 2024. The table changes, then the "Choose a payment date" notice appears.
  8. View-only person and read-only "sign in as": the step 8 figures show, and there's no confirm button.
- **Hand-worked figures:** each new figure in the tests is worked by hand first. The tax advisor signs off the scale rules and the untaxed allowances.

## Open items

- **HELP employees:** until addition C is built, anyone with a study loan is under-withheld. Payroll shouldn't run real pays before STP is connected anyway (`docs/PLAN.md`).
- **Reporting tab:** it stays disabled until a phase gives it a page. Phase 4's pay run history is the likely first one.
