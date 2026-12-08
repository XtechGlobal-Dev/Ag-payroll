# Accountant Genie Payroll

Next.js + TypeScript app (`server/` backend, `src/` frontend, one `.env`): the Payroll app for Accountant Genie, built as a separate project that plugs into Accountant Genie the way Xero's apps plug into Xero. It copies the "Gross Pay Run Classic" prototype artifact. See README.md for structure and scripts.

@AGENTS.md

## Plan (approved 2026-12-02)

The full plan is in `docs/PLAN.md`:
- Single sign-on with Accountant Genie, using OpenID Connect with Accountant Genie as the identity provider.
- Businesses come from Accountant Genie, and Payroll is tied to the billing plan.
- Then PAYG, posting to the ledger, and STP.

Milestones:
- **M1** (this repo: rename, Accountant Genie look, Classic port) was done on 2026-12-02.
- **M2** (Accountant Genie identity provider) was built on 2026-12-02 on branch `feat/app-sso` of the staging repo, uncommitted. Its contract for this app is documented in that repo's CLAUDE.md, section "App sign-in":
  - Endpoints: `/.well-known/openid-configuration` and `/oauth/{authorize,token,userinfo,jwks,end-session}`.
  - Client id `payroll`. Scopes: `openid profile email clients:read accounts:read journals:write`.
  - id_token claims: `sub`, `email`, `name`, `firm_id`, `firm_name`, `role`, `platform_role`, `impersonated`, `read_only`, `apps`, `sid`.
  - Back-channel logout POSTs a form field `logout_token`.
  - The app reads `GET /api/v1/clients` and `GET /api/v1/clients/{id}/accounts` with its access token.
  - Migrated on the local Accountant Genie database on 2026-12-02 (with `prisma db execute`, because that database is kept by `db push`).
- **M3** (swap local sign-in for Accountant Genie sign-in here) was built on 2026-12-02 (see "Sign-in and businesses" below). It hasn't been clicked through in a browser yet.
- **M4** (Apps launcher in Accountant Genie, then staging) was built on 2026-12-02. In Accountant Genie, each client has a "Payroll" entry tagged App that opens that business in Payroll (`/o/<clientId>`, new tab; `appLinks` in `billing/apps.ts`, `PAYROLL_BASE_URL`). The firm-wide "Apps" group was removed on 2026-12-04 (user decision): Payroll is only opened on a client. The staging checklist is `docs/STAGING.md`.
- **Scope covers every phase** (user decision 2026-12-03, replacing the 2026-12-02 stop at M4).
  - Each phase gets its own plan before any code. Phase 3 (PAYG tax, super and net pay, plus the artifact's layout) is planned in `docs/PHASE3.md` and was built on 2026-12-03 (artifact version `1796265854-168f`). It hasn't been clicked through in a browser yet.
  - Outside APIs that haven't arrived (Accountant Genie journal posting, the super clearing house, ATO STP) go behind connectors with manual stand-ins; see the `docs/PLAN.md` roadmap.
  - Test everything on localhost, then the user pushes to staging. Nothing goes to production.
- **Build only what the artifact has** (user decision 2026-12-03). The rules it leaves out are listed in `docs/PHASE3.md` Part 5 ("Pending additions"): HELP/STSL, the maximum contribution base, salary sacrifice, the Schedule 5 bonus method, limits on untaxed allowances, public holidays in the super due date, and Payday Super's 20 days for a first contribution to a new fund. The user adds them later; don't build them unprompted.

Rules for this work:
- Accountant Genie repos:
  - Staging is `E:\PROJECTS\Accountant_Genie`. All Accountant Genie changes go there as PRs, on their own branch or worktree, never on someone's checked-out branch.
  - Production is `E:\PROJECTS\Accountant_Genie_pro`. It gets changes through the fork sync; never edit it directly.
- Only firm staff sign in (user decision 2026-12-02); business-owner logins come later.

## Artifact connection (read before any change)

- **Source of truth since 2026-12-02 (user decision):** the "Gross Pay Run Classic" artifact, https://claude.ai/artifact/F2KaBgna1ZoQfbTmz9F82G. Before that the app followed "Gross Pay Run" (557X4rvE7W3vgi15WyrXR9), which is no longer synced.
- **Never publish, edit or delete the artifact.** Use Artifact `read` only.
- **Syncing.** This app follows every update from the artifact. To pull updates, run `/sync-artifact` or follow these steps:
  1. Artifact `read` the live version and note its version id.
  2. If the id matches the last row of `reference/SYNC.md`, there is nothing new.
  3. Otherwise diff it against `reference/artifact-latest.html` and port only the changes: rules and data into `server/`, screens and styles into `src/`.
     - Keep the artifact's CSS class names so diffs map one to one.
     - Copy its structure, layout and behaviour. Colours, radii and fonts follow the Accountant Genie theme (see below), so map the artifact's colours to the theme tokens instead of pasting its hex values.
     - **Layout follows the artifact** (user decision 2026-12-03, replacing "Classic's older page layout is not ported" of 2026-12-02): its page header, summary strip, tables and docked Flow panel. See `docs/PHASE3.md` Part 1. The one exception is the navigation: the artifact's top bar (business switcher and tabs) is a side bar here (user request 2026-12-08), and its "Learning prototype" strip is not shown (user request 2026-12-08). Don't port either back.
  4. Keep the engine pure. What the artifact does to saved data on load (`exInit`) goes into `upgradeState` (`server/payroll/state.ts`, run by `loadState` and the PUT route), and never adds sample data to a company's saved employees.
  5. Run `npm run typecheck`, `npm test` and `npm run build`. A sync that changes award rates or the engine must keep the hand-worked figures in `tests/` passing. Update a test only when the artifact's rule really changed, and say so.
  6. Replace `reference/artifact-latest.html` with the new version and add a row to `reference/SYNC.md`.
- **Allowances, bonus types and the leading hand** (from Classic, ported 2026-12-02):
  - `ALLOWANCE_TYPES`, `BONUS_TYPES` and `allowanceRate` live in `server/payroll/award.ts`.
  - `allPurposeOf`, `bonusLines` and `allowanceLines` live in `engine.ts`. `base0` is the rate before the all-purpose allowance; the salary check and % of salary bonuses use it.
  - The step 5 screens are in `src/components/wizard/Extras.tsx`; hand-worked tests are in `tests/extras.test.ts`.
- **Step 8: tax & net pay** (phase 3, ported 2026-12-03):
  - The tax tables are in `server/payroll/tax-tables.ts`: ATO Schedule 1 by payment date, as integers (a and b in ten-thousandths), plus the no-withholding allowances and the super rate.
  - `server/payroll/payg.ts` holds `taxScaleFor` (scale 1–6 from the TFN declaration, including `Employee.medicare`), `payg` (taxable pay, weekly x, y = a × x − b, back to the period, super, its due date, net pay) and `runTotals` (W1, W2, super, net). It is pure; the provider exposes it as `tax(id)`.
  - Hand-worked tests are in `tests/payg.test.ts` (sample run: W2 $2,523.00, net $6,055.30, super $994.90).
  - Screens: `StepTax.tsx`, the step 2 scale block, and `src/components/tax/TaxParts.tsx` (scale grid, rate table, formula box), used by the calculation and flow views.
  - Rules the artifact leaves out are the pending additions in `docs/PHASE3.md` Part 5. The ATO check findings are under "ATO check" there.
- **Theme** (user decision 2026-12-02, replacing the purple TAXUP theme of 2026-12-01): Accountant Genie's colours, fonts and logo, so Payroll feels like the same product. The layout is the artifact's (2026-12-03).
  - The side bar is white, in the redesign's blues (2026-12-08; before that a top bar, first Accountant Genie's navy), with the open page as a soft blue row with an accent mark. White page header and cards on the cool grey `--bg`; buttons and links on the screens not yet redesigned are still the accent `--brand` #2563eb.
  - Plus Jakarta Sans for text, Geist for figures (`.num`), and the Accountant Genie logo (`public/images/`).
  - Tokens live at the top of `src/app/globals.css` and follow Accountant Genie's `app/globals.css`. The `--blue*` names are kept for artifact mapping but hold the accent.
  - Shared shell:
    - `src/components/shell/SideNav.tsx` (was `TopNav.tsx`): logo (`logo-full.png`; `logo-mark.png` when folded) and the "Payroll" pill; "Overview" (Businesses with a count, Admin for staff); "Business" with the chooser (`.org-btn`: the open business's tile and name; its menu has a "Your businesses" heading with the count, a search box past six, then a row per business: tile, the name on one line and a small line with entity type and state, `businessMeta`. The menu stays inside the side bar, because the user did not want it sticking out over the page, 2026-12-08; names wrapped onto two lines did not look good either, so a long name is cut with an ellipsis and the row's title holds the full name) and the open business's pages (Home, Employees, Payroll; Reporting is disabled); at the foot what needs attention, "Accountant Genie" (`NEXT_PUBLIC_AG_URL`), the user menu (opens upwards) and `SessionWatch`.
      - It folds to a rail of icons; the choice is the `agp_side` cookie (`SIDE_COOKIE`), read in `shellNav`, so the server draws it right the first time.
      - Under 1000px it is a drawer opened from `.mobilebar`, whose height is `--topbar-h` (0 on wide screens; the pay run screen's `.drawer` uses it).
    - `AppShell.tsx` is the page frame for the non-pay-run pages: `.appframe` (side bar, then `.appmain` with `.page-header` and `.container`).
    - `shell-data.ts` (`shellNav`) builds the switcher list from the `organisations` cache, each with its tile (`businessLook`).
  - The pay run screen (`PayrollApp`) is the artifact's dock (`.dockwrap`) beside the side bar: page header, summary strip (`.summary-strip.s7`), notice and cards, footer and the sticky Back / Next bar, beside the Calculation & flow panel (`.drawer`), which is docked to the top of the window. Drag and collapse behaviour is unchanged.
- **Sign-in and businesses (M3, 2026-12-02).** Payroll keeps no passwords. People sign in with their Accountant Genie account (OpenID Connect, code + PKCE).
  - **Routes:** `/auth/login` → Accountant Genie `/oauth/authorize` → `/auth/callback` (code swap, id_token check, session). `/auth/logout` (POST) goes on to Accountant Genie's end-session. `/auth/backchannel-logout` is where Accountant Genie ends sessions.
  - **Code:** the pure rules are in `server/auth/oidc-core.ts` (tested in `tests/auth.test.ts`); the network side is `server/auth/oidc.ts`.
  - **Session:** `server/auth/session.ts` (`app_sessions`, cookie `agp_session`). It holds the Accountant Genie tokens encrypted (`sealToken`) and renews them about a minute before expiry. A guarded update (`refreshing_until`) makes one request the renewer; Accountant Genie revokes a reused refresh token. A refused renewal ends the session.
  - **Real-time sign-in status (2026-12-03):** `src/components/shell/SessionWatch.tsx` sits in the side bar (`SideNav`), so it is on every signed-in page. Every tab asks `GET /auth/status` (`liveStatus` in `session.ts`) every 15 seconds while visible, when it comes back into view, and once when it opens. Payroll tabs also tell each other over the `agp-session` BroadcastChannel; Sign out announces itself, and the other tabs check 1.5 seconds later.
    - `liveStatus` asks Accountant Genie's userinfo with the stored access token. That catches every way an Accountant Genie session ends, and it never renews or counts as activity.
    - When the session has ended, the tab goes to `/auth/login?returnTo=<page>`. When someone else is signed in, it reloads.
    - A save refused with 401 also sends the person to sign in (`SignedOut` in `src/lib/api.ts`).
  - **Who may do what follows Accountant Genie:** firm staff edit; viewers and read-only "sign in as" only look; platform staff see every firm's businesses at `/admin`, view only. The rules are in `server/auth/access-rules.ts`, and another firm's business is a 404.
  - **Businesses are Accountant Genie clients:** `GET /api/v1/clients` is read with the person's access token and cached in `organisations` (`server/store/org-store.ts`), refreshed every 5 minutes and when an unknown id is opened. Archived ones are view only.
  - **Pages:** `/` lists the firm's businesses. `/o/[clientId]` is the dashboard, `/o/[clientId]/pay-runs` the pay run screen (`PayrollApp`), `/o/[clientId]/employees` the employees page, and `/admin` the staff view. The API is `/api/organisations/[clientId]/payrun`. Each business's pay run is one JSON document in `org_payruns`.
  - **UI redesign (user request 2026-12-08, branch `ui-redesign`):** the user redesigns the app screen by screen and supplies the design. Done so far: the side bar and the businesses page (`/` and `/admin`), built from the user's design file "Payroll businesses, redesign" (an HTML mock-up; its icons and proportions are followed) and then changed by the user's feedback below. Two earlier versions of mine were replaced by it, the first rejected as too basic.
    - **Wire every screen fully** (user request 2026-12-08): a redesigned screen ships with all its controls working, not as a picture. On the businesses page: the filters live in the address (`?q`, `?stage`, `?state`, `?type`), "Add" opens Accountant Genie's New client dialog (`/clients?new=1`), and a "Not set up" card's "..." menu has one item, Edit in Accountant Genie (`/clients/<id>/details`; the user removed the rest as clutter, 2026-12-08: don't add items back). The search box shows the `/` key. The list's Business, Employees and Payroll headings sort (`?sort=name`, `-employees`...). A stage tab with nothing in it is dimmed and says how a business gets there. The archived table is folded until opened. The filters in use show as chips under the table's head (each one removes itself; "Clear all"). "Refresh" beside "Synced N min ago" reads the firm's businesses from Accountant Genie now (`refreshBusinessesAction` in `src/app/business-actions.ts`, at most every 10 seconds; `lastOrganisationsSync` and `syncProblemText` in `org-store.ts`); `/admin` has no Refresh.
    - **Corners** (user feedback 2026-12-08: first "only 5px", then "more, a little under what it was"): `--rd-r` 10px on redesigned screens, `--rd-r-lg` 14px on the big panels; small tags 7–8px. Circles stay round. Use the tokens, not new numbers.
    - **Keep it light** (user feedback 2026-12-08: the page looked dark): a near-white ground (`#f9fbff`), white panels with a thin line and a faint shadow, a brighter masthead. Text is a soft navy, not near-black (`--rd-ink` `#27325f`, `--rd-text`, `--rd-muted`), and bold is 600, with 700 only for the page's few headline figures (second round of the same feedback: the text looked too dark).
    - **Everything in one table** (user request 2026-12-08): under the tiles, one panel (`.dir-table`) holds the count, the Cards / List switch and the businesses, a band per group (`.biz-group`); no cards floating on the page. Footnotes are one short line.
    - **"Not set up" cards can be dragged into any order** (user request 2026-12-08), in the cards view. The order is the person's own, kept in this browser (`localStorage` `agp-biz-order`, business ids), not on the server; "Reset order" in the group's band goes back to A to Z. The same move works from the card's grip with the arrow keys. A drag let go outside the cards changes nothing. These cards stay full size (the user rejected a smaller version the same day). The chosen pipeline tile is a tab (an accent bar on the panel's lower edge and accent text), not a bordered box (user feedback 2026-12-08).
    - **Sizes are about a fifth smaller than the design file** (user feedback 2026-12-08: at the design's own sizes the page looked too big at 100% zoom). Base text 14px, buttons 38px high, side bar 248px, four cards to a row on a wide screen; phones keep 42px buttons. Scale later screens the same way.
    - Kept from Accountant Genie: Plus Jakarta Sans and Geist (the design uses Figtree) and the logo image. The design's own blues are the `--rd-*` tokens at the top of `globals.css` (accent `#1730d8`, ink `#27325f`); use them on redesigned screens.
    - **The page fills the window** (user request 2026-12-08): the blue masthead runs edge to edge, flush with the side bar, the top of the window and the right edge (no rounded corners, no gap), and the page has no max width. The masthead's text, the tabs, the table and the footnote line up on one pair of gutters (`--dir-l` / `--dir-r` on `.dir`: 24px, growing to 36px on a very wide window, 14px on phones). The masthead has no breadcrumb (the user removed "Payroll > Businesses" the same day: don't add it back); its search and Add button sit level with the title.
    - `src/components/dashboard/BusinessDirectory.tsx` (client) draws the whole page beside the side bar: a blue masthead (title, a line about the firm, search with State and Type filter chips, "Add in Accountant Genie"; `/` focuses the search), the payroll pipeline tiles lifted over the masthead's edge (All businesses and the four stages with counts; a tile filters), then the table panel: the count with the Cards / List switch (List unless the person chose cards, user request 2026-12-08; kept in `localStorage` `agp-biz-view`) and the businesses. Cards: one grid of cards per group, "In progress" (any stage past "Not set up") with the four steps as a slim bar (`.bprog`), the stage, when it was saved and what comes next, and "Not set up" with a dashed "Add a business" card. (The first version drew "In progress" as full-width rows with a stepper; the user asked for something that takes less room when there are many, 2026-12-08.) The cards view shows the first 4 in progress and the first 8 not set up (`LIVE_LIMIT`, `IDLE_LIMIT`; user request 2026-12-08), with "Show all N" under the group; a search shows every match. The table stretches to the foot of the window (`.dir` is a column as tall as the window; user request 2026-12-08), so a short list leaves no empty page under it. List: column headings and rows. Archived businesses are a second table. The name link is stretched over the card or row, so the whole of it opens the business.
    - `business-rows.ts` builds the rows on the server (dates, labels, entity and state, the tile's picture from a word in the name, and its colour; the button's name by stage: Set up payroll, Start pay run, Continue pay run, Open pay run, or View for people who can only look; and `next`, the line over the buttons of a business under way); `business-stages.ts` holds the four stages.
    - `src/components/ui/duo-icons.tsx` (`Duo`) holds the design's two-tone icons; use it on redesigned screens.
    - **One icon style: a white picture on a glossy gradient tile** (user feedback 2026-12-08: the business tiles are right; the side bar's thin two-tone line icons were not). A business's tile (`.biz-tile`, and `.org-tile` in the side bar's chooser), the pipeline tabs (`.pipe-ic.live`) and each side bar link (`.side-ic`, 26px: Businesses `g0`, Admin `g-slate`, Home `g5`, Employees `g3`, Payroll `g1`; Reporting is greyed until it exists) all use it; the colours are `.g0`–`.g5` and `.g-slate`. The chooser with no business open is a blue tile with the briefcase, not a dashed box. Don't turn the tiles into soft tints: I tried that the same day after misreading the feedback, and it was the wrong way round.
    - `AppShell` has `bare` (side bar only; the page draws its own header and `<main>`).
    - Styles: the side bar section near the top of `globals.css` (`.appframe`, `.sidenav`, `.side-*`, `.org-*`, `.mobilebar`), and at its end the `.masthead*`, `.filter-*`, `.chip`, `.pipe*`, `.dir-*`, `.seg`, `.bcard*`, `.bprog*`, `.bbtn`, `.biz-*` and `.tone-*` / `.g0`–`.g5` rules. `.hero` is already taken by the business dashboard.
    - **Loading skeletons on every page** (user request 2026-12-08): `src/app/loading.tsx` (businesses, admin) and `src/app/o/[clientId]/loading.tsx` (a business's three pages) draw the page's outline from `src/components/shell/Skeletons.tsx` (`.sk` bars in the real frames). A new page needs its outline there. Because pages now stream, a business that isn't the person's still shows the not-found page but with HTTP 200, not 404 (Next: the status is fixed once the skeleton is sent).
    - To look at a signed-in page without signing in, add a throwaway page under `src/app/auth/` (public in `proxy.ts`) with mock data and a stub for `/auth/status`, and delete it afterwards.
  - **Old addresses** (`/login`, `/payroll`, `/ca/…`, `/super-admin`…) redirect (`next.config.ts`). The tables from before (`users`, `companies`, `sessions`, `otp_codes`, `password_reset_tokens`, `payruns`) are left in the database untouched and unused.
  - **Settings:** `AG_CLIENT_ID` / `AG_CLIENT_SECRET` (from `npm run oauth:client` in Accountant Genie), `AG_ISSUER` (blank = `NEXT_PUBLIC_AG_URL`), `AG_API_BASE_URL` (blank = issuer), and `APP_URL` (the callback is `APP_URL/auth/callback`, registered exactly).
- **Payroll additions to the artifact's rules** (keep them when syncing):
  - **Tax figures follow the law** (user decision 2026-12-04, from the ATO check in `docs/PHASE3.md`).
    - In the 2024–26 table, three `b` cells hold the legislative instruments' figures: Scale 3 "3,653 and over" 474.0385, and Scale 6 106.4962 ("less than 865") and 222.1981 ("less than 1,053"). The artifact has 473.9615, 106.4577 and 222.1596.
    - Scale 4 (no TFN) applies 47% / 45% to the pay's own earnings, cents ignored in the earnings and in the result. The artifact goes through weekly earnings, so it shows Zara at $668 instead of $669.
    - Code: `tax-tables.ts` and `payg.ts`; tested in `tests/payg.test.ts`.
  - **Leave keeps the period balanced** (user request 2026-12-01). Setting or removing a leave line for a non-casual moves weekday ordinary hours by the part that would go over (or fall short of) the expected ordinary hours, with a toast. Code: `server/payroll/leave.ts` via `setLeaveHours` in `src/state/transitions.ts`; highlighted by `LeaveRule` on steps 5 and 6; tested in `tests/leave.test.ts`.
  - **The flow panel steps are an accordion** (user request 2026-12-01). One step is open at a time, and Next / Back opens the new current step and closes the rest. Code: `onlyOpen` in `src/components/panel/FlowView.tsx`, used by `SidePanel.tsx`.
- **Payroll addition: the Active employees panel and the Employees page** (user request 2026-12-01).
  - The business dashboard has an "Active employees" panel (employees with `inc !== false`) with "+ Add employee". The form posts to `addEmployeeAction` (`src/app/employee-actions.ts`), which checks and adds the employee to the saved pay run document (`server/payroll/roster.ts`, tested in `tests/roster.test.ts`). With a run open, they join it and it goes back to draft.
  - The "Employees" tab opens `/o/[clientId]/employees` (`src/components/employees/`). It lists every employee on file, has the same Add employee dialog, and has an Active switch (`setEmployeeActiveAction`). The switch sets the include-in-new-pay-runs flag without touching an open run. View-only people see the list only.
  - The actions take a hidden `companyId` (the business id) and check `orgAccess`.
  - New businesses start with no employees (`emptyState()` in `server/payroll/sample-data.ts`, used by `loadState`; user decision 2026-12-01). "Reset sample data" still uses `defaultState()`.
- **Branding:** the app is **Accountant Genie Payroll** (package `ag-payroll`; renamed from TAXUP on 2026-12-02). The artifact still says "paysmith"; never port that name or TAXUP back.
- **Local ports:** `npm run dev` serves on 3001 because Accountant Genie uses 3000 (`APP_URL` and `NEXT_PUBLIC_AG_URL` in `.env`).
- **npm scripts** call `node node_modules/...` directly because the `&` in `payrollR&D` breaks the Windows `.bin` shims.

## Working with the user

- Chat in English (switched from Hinglish on 2026-12-01).

---

# R&D notes: Accountant Genie

Research, notes and design thinking for the Accountant Genie product. The real Accountant Genie codebase (with `server/samples/ato-benchmarks/`, `getProfitAndLoss`, and its own CLAUDE.md) lives elsewhere, so claims about that code cannot be verified from here. Keep English for technical terms: turnover, cost of sales, band, ratio, benchmark.

## Topic 1: ATO benchmark report — AI or rules?

Source: a design page titled "Should AI write the ATO benchmark report, or should rules?" (Accountant Genie · Reports), reviewed from screenshots on 2026-11-23.

### The question

How to turn a client's ledger plus the ATO Small Business Benchmarks into a report: fixed system rules, an LLM, or both.

### Conclusion on the page

System rules generate every figure. The report is arithmetic on two tables already held: the ATO ranges and the client's P&L. AI adds nothing to the numbers and breaks the product rule that an LLM never calculates a tax figure (an LLM may classify, never compute; never parse free text for an accounting decision).

### What the ATO file contains

One sheet, "Key ratios 2023-24", from the 2023–24 workbook (data.gov.au, CC BY 2.5 AU).

- 100 industries, one row each, every name matching the product's industry list exactly.
- All 100 have a Total expenses ÷ turnover range.
- 53 also have a Cost of sales ÷ turnover range (retail, food, trades with stock).
- 2–3 turnover bands per industry, stored as text ("$65,000 - $250,000", "More than $600,000"); 4 industries have only two bands.
- Ratios are stored as fractions (0.81 = 81%). A dash or "N/A" means the ATO publishes no range.
- Not in the file: labour, rent and motor vehicle ratios, the averages, and which ratio is the ATO's "key" one.

Sample row, Coffee shops: total expenses 73–86% / 81–90% / 86–93% and cost of sales 34–42% / 35–41% / 33–38% for the low / medium / high bands; bands start $65,000 – $250,000, then $250,001 – $600,000.

### The three approaches

- **A, System rules (recommended, build this).** Import and check the ATO workbook once a year. Per client: P&L for the year → account map → ratios → band and range lookup → report (page, Excel, PDF). Same answer every run, traceable to journal lines, $0 per report.
  - Account map: turnover = accounts 200, 201, 213 less 290; cost of sales = COGS accounts; total expenses = all, less income tax and disposals.
- **B, AI writes the report (not suitable, don't build).** Sends the whole P&L and ATO table to a model. Arithmetic can be wrong, the answer differs per run, the wrong band is possible, no journal line sits behind a figure, tokens are spent on every view. The ATO uses these ratios to look for unreported income, so a wrong figure is a real risk to the client.
- **C, Rules plus AI commentary (optional, later, only if accountants ask).** Approach A unchanged. The AI gets the structured result only (no narrations, names or account numbers) and writes two or three sentences. A rule then checks that every number in the text appears in the result, or the paragraph is dropped. A fixed sentence per verdict covers most of this with no AI.

### Worked example (made-up café, FY2026, Pty Ltd)

- Turnover $420,000 → band $250,001 – $600,000. Cost of sales $175,000. Total expenses $372,000.
- Cost of sales ÷ turnover = 41.67% → 42%. Range 35–41%. Above range.
- Expected turnover from cost of sales = 175,000 ÷ 41% to 175,000 ÷ 35% = $426,829 to $500,000. Actual is $6,829 under.
- Total expenses ÷ turnover = 88.57% → 89%. Range 81–90%. Within range.

### Build plan for Approach A

1. Tables for a benchmark release: release (year, file hash, who published) → industry → band (from/to in cents) → range (whole %). Platform data, never edited in place.
2. Importer for this exact workbook: reads header names, parses the band text and "N/A", turns 0.81 into 81. Preview, then publish, with an audit row.
3. Account map in code, versioned.
4. Benchmark service: reads `getProfitAndLoss` for the year, picks the band, works the ratios and expected turnover, lists data quality warnings.
5. Report page, Excel and PDF, under Reports and in the EOFY pack, with release year, map version and CC BY attribution.
6. Tests: all 100 rows parse, band edges, below the lowest band, rounding at .5, the worked example, the cross-firm (IDOR) test.

### Decisions still open (the user's to make)

- Labour, rent and motor vehicle: ship with the two ratios in the file, or have staff type the other three from the ATO website each year (about 900 figures).
- Account map sign-off: the registered tax advisor should confirm it, including 672 disposals, 679 income tax, and the fallback when sales are under half of total income.
- Industries with no benchmark: the other 46 industries and "Other" show "No ATO benchmark for this industry".
- Partial year: current year to date, annualised to pick the band and marked provisional, or completed years only.

### Issues found when reviewing the page

- Rounding edge case: the ratio verdict uses the rounded percentage, the expected-turnover check uses the unrounded one. A ratio of 41.4% rounds to 41% ("within range") while expected turnover still says "under the expected range". Both checks should use one rule, and a test should cover it.
- The box heading "Ratios in whole cents" does not match its text "rounded to whole %".
- On the third bar of the worked example, the "→ 89%" label overlaps the marker label.
- The comparison table says Approach C sends "Ratios only" to the provider, but the flow sends numbers and verdicts including expected turnover in dollars.
