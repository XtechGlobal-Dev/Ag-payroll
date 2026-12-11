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
  - **Payroll is part of a billing plan** (user decision 2026-12-11): Accountant Genie's Plans & pricing has "Includes Payroll" on any new or existing plan, and on an Enterprise proposal. Built on branch `feat/payroll-in-plans` of the staging repo (worktree `E:PROJECTSAccountant_Genie-plan-apps`), uncommitted. `npm run app:grant` is still there for one firm outside its plan.
- **Scope covers every phase** (user decision 2026-12-03, replacing the 2026-12-02 stop at M4).
  - Each phase gets its own plan before any code. Phase 3 (PAYG tax, super and net pay, plus the artifact's layout) is planned in `docs/PHASE3.md` and was built on 2026-12-03 (artifact version `1796265854-168f`). It hasn't been clicked through in a browser yet.
  - Outside APIs that haven't arrived (Accountant Genie journal posting, the super clearing house, ATO STP) go behind connectors with manual stand-ins; see the `docs/PLAN.md` roadmap.
  - Test everything on localhost, then the user pushes to staging. Nothing goes to production.
- **Build only what the artifact has** (user decision 2026-12-03). The rules it leaves out are listed in `docs/PHASE3.md` Part 5 ("Pending additions"): HELP/STSL, the maximum contribution base, salary sacrifice, the Schedule 5 bonus method, limits on untaxed allowances, public holidays in the super due date, and Payday Super's 20 days for a first contribution to a new fund. The user adds them later; don't build them unprompted. **The user asked for some of them on 2026-12-11** ("saved but the pay run ignores it: fix all"): HELP/STSL, salary sacrifice (a pay template line) and public holidays in the super due date are built, with the Taxes tab's other answers (`docs/research/withholding-schedules.md`). Still pending: the maximum contribution base, Schedule 5, limits on untaxed allowances, and the 20 days.

Rules for this work:
- Accountant Genie repos:
  - Staging is `E:\PROJECTS\Accountant_Genie`. All Accountant Genie changes go there as PRs, on their own branch or worktree, never on someone's checked-out branch.
  - Production is `E:\PROJECTS\Accountant_Genie_pro`. It gets changes through the fork sync; never edit it directly.
- Only firm staff sign in with Accountant Genie (user decision 2026-12-02); business-owner logins come later. Employees have their own pages through a private link and a password (user request 2026-12-11; `.claude/rules/staff-portal.md`).

## Artifact connection (read before any change)

- **Source of truth since 2026-12-02 (user decision):** the "Gross Pay Run Classic" artifact, https://claude.ai/artifact/F2KaBgna1ZoQfbTmz9F82G. Before that the app followed "Gross Pay Run" (557X4rvE7W3vgi15WyrXR9), which is no longer synced.
- **Never publish, edit or delete the artifact.** Use Artifact `read` only.
- **Syncing.** This app follows every update from the artifact. To pull updates, run `/sync-artifact` or follow these steps:
  1. Artifact `read` the live version and note its version id.
  2. If the id matches the last row of `reference/SYNC.md`, there is nothing new.
  3. Otherwise diff it against `reference/artifact-latest.html` and port only the changes: rules and data into `server/`, screens and styles into `src/`.
     - Keep the artifact's CSS class names so diffs map one to one.
     - Copy its structure, layout and behaviour. Colours, radii and fonts follow the Accountant Genie theme (see below), so map the artifact's colours to the theme tokens instead of pasting its hex values.
     - **Layout follows the artifact** (user decision 2026-12-03, replacing "Classic's older page layout is not ported" of 2026-12-02): its page header, summary strip, tables and docked Flow panel. See `docs/PHASE3.md` Part 1. The one exception is the navigation: the artifact's top bar (business switcher and tabs) is a side bar here (user request 2026-12-08), and its "Learning prototype" strip is not shown (user request 2026-12-08). Don't port either back. **The pay run and payslip screens are the second exception** (user request 2026-12-11): they are laid out as Xero's, with the artifact's steps and Flow panel behind "Step by step" (`.claude/rules/leave-times.md`).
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
    - The frame, side bar, business chooser and their motion: `.claude/rules/shell.md`.
  - The pay run screen's step-by-step view (`PayrollApp`; since 2026-12-11 it opens from a payslip) is the artifact's dock (`.dockwrap`) beside the side bar: page header, summary strip (`.summary-strip.s7`), notice and cards, footer and the sticky Back / Next bar, beside the Calculation & flow panel (`.drawer`), which is docked to the top of the window. Drag and collapse behaviour is unchanged.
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
  - **Opening Payroll (`/`, user request 2026-12-09):** there is no list of all the firm's businesses any more (don't bring it back). `/` reads the firm's businesses from Accountant Genie, then redirects to the business last opened in this browser, like Vercel, Render or Neon reopen the last project. That business is the `agp_last_org` cookie (`LAST_ORG_COOKIE` in `nav-types.ts`), which `SideNav` writes whenever a business is open. `/` uses it only if it is one of the person's own businesses; otherwise it opens the firm's first (A to Z, archived last). A firm with no businesses sees an empty state with "Add a business in Accountant Genie". Switching is the chooser in each business's header. The side bar's logo goes to `/`, so to the last business. `src/app/loading.tsx` draws a business page's outline; `/admin` has its own `loading.tsx` with the directory outline.
  - **Pages:** `/` opens the last business (above). `/o/[clientId]` is the Overview (the business dashboard), `/o/[clientId]/pay-runs` the pay run screen (`PayrollApp`), `/o/[clientId]/employees` the employees page, `/o/[clientId]/leave`, `/timesheets` and `/settings` the Leave, Timesheets and Payroll settings pages, and `/admin` the staff view. `/onboard/…` is an invited person's self-onboarding page, and `/staff/…` an employee's staff portal (`.claude/rules/staff-portal.md`): the two pages outside `/auth` that open without an Accountant Genie sign-in (see `.claude/rules/self-onboarding.md`). The API is `/api/organisations/[clientId]/payrun`. Each business's pay run is one JSON document in `org_payruns`.
  - **UI redesign (branch `ui-redesign`):** the user redesigns the app screen by screen and supplies the design. The notes and the user's decisions on each screen are in `.claude/rules/`. Each file loads by itself when you open the code it is about; before changing a screen, read its file. Add new notes there, not here.
    - `ui-design.md`: rules for every screen (corners, sizes, icons, date fields, skeletons, previewing without signing in).
    - `shell.md`: side bar and page header. `dashboard.md`: the staff view and a business's Overview.
    - `employees.md`: the Employees list (with its pages), invite, the Onboarding list and Review, bulk import, New employee, the Update page, Update pay rates and an employee's own page, and the invite emails. `self-onboarding.md`: the invited person's own page. `leave-times.md`: Leave, Timesheets and Payroll settings, and what goes into a pay run by itself.
  - **The invites, bank accounts and each employee's record (`Employee.rec`) never go to the firm's browser whole** (`stateForBrowser` / `keepServerOwned` in `state.ts`): keep both calls when changing the pay run route or page. The three exceptions (the invited person's own account number on their own page, "Show" on the firm's Review of an invite, and a pay run's bank file) are in `self-onboarding.md`, `employees.md` and `leave-times.md`.
  - **Old addresses** (`/login`, `/payroll`, `/ca/…`, `/super-admin`…) redirect (`next.config.ts`). The tables from before (`users`, `companies`, `sessions`, `otp_codes`, `password_reset_tokens`, `payruns`) are left in the database untouched and unused.
  - **Settings:** `AG_CLIENT_ID` / `AG_CLIENT_SECRET` (from `npm run oauth:client` in Accountant Genie), `AG_ISSUER` (blank = `NEXT_PUBLIC_AG_URL`), `AG_API_BASE_URL` (blank = issuer), and `APP_URL` (the callback is `APP_URL/auth/callback`, registered exactly).
- **Payroll additions to the artifact's rules** (keep them when syncing):
  - **Tax figures follow the law** (user decision 2026-12-04, from the ATO check in `docs/PHASE3.md`).
    - In the 2024–26 table, three `b` cells hold the legislative instruments' figures: Scale 3 "3,653 and over" 474.0385, and Scale 6 106.4962 ("less than 865") and 222.1981 ("less than 1,053"). The artifact has 473.9615, 106.4577 and 222.1596.
    - Scale 4 (no TFN) applies 47% / 45% to the pay's own earnings, cents ignored in the earnings and in the result. The artifact goes through weekly earnings, so it shows Zara at $668 instead of $669.
    - Code: `tax-tables.ts` and `payg.ts`; tested in `tests/payg.test.ts`.
  - **Leave keeps the period balanced** (user request 2026-12-01). Setting or removing a leave line for a non-casual moves weekday ordinary hours by the part that would go over (or fall short of) the expected ordinary hours, with a toast. Code: `server/payroll/leave.ts` via `setLeaveHours` in `src/state/transitions.ts`; highlighted by `LeaveRule` on steps 5 and 6; tested in `tests/leave.test.ts`.
  - **A confirmed pay run is locked** (user request 2026-12-11; before, any later change to an employee reopened it and took back its payslips). It keeps its own copy of what it paid (`PayRun.paid`), so later changes to employees, rates or settings wait for the next run. "Revert to draft" on its page asks first, then makes it a draft (a new run id; `was` is the old one) and takes its payslips back until it is confirmed again. A save from a tab with the old run is refused (409). "An open pay run" in these notes means a draft one. Code: `server/payroll/locked-run.ts`, `revertRun` in `pay-runs.ts`; tested in `tests/locked-run.test.ts`.
  - **The flow panel steps are an accordion** (user request 2026-12-01). One step is open at a time, and Next / Back opens the new current step and closes the rest. Code: `onlyOpen` in `src/components/panel/FlowView.tsx`, used by `SidePanel.tsx`.
  - **Discard draft** (2026-12-10, from the test round: there was no way back from "Generate pay run" short of "Reset sample data"). A draft run's page has a red "Delete" at its foot, for editors, which asks first (2026-12-11; before, "Discard draft" on the old pay runs page). The business goes back to "no pay run"; the employees and the hours typed for them stay on file. A confirmed run is not discarded. Code: `discardRun` in `src/state/transitions.ts`, the button in `DraftRun.tsx`; tested in `tests/roster.test.ts`.
- **Fixes from the test round of 2026-12-10** (user request: "fix all the issues"; each was checked in the browser):
  - **An invite to an employee's email is refused** (`addInviteToState`): "This email address belongs to <name>, who is already on file under Employees." Before, reviewing that invite could put the same person on file twice.
  - **No minimum age** (user decision 2026-12-10: "remove the limit, anyone can use it"). A minimum of 13 was built that morning and removed the same day. A date of birth only has to be a real day, not in the future and not over 120 years ago, as before; the date of birth calendars go up to today. Don't add an age limit back.
  - **An hourly rate has two decimal places at most** (`checkNewEmployee`, `checkPayRates`): a third ("28.505") is refused, where it used to be rounded without a word; zeros at the end are fine. A salary is still rounded to whole dollars.
  - **A deleted employee's ID is never used again**: `AppState.empSeq` is the highest number ever deleted (`removeEmployeeFromState` sets it), `newEmployee(existing, after)` starts past it, and `keepServerOwned` never lets a pay run tab bring it down. "Reset sample data" starts it again.
  - **The message after Add employee names only what is still missing** (`EmployeeDetail`, from `todoNote`): someone reviewed from self-onboarding has usually sent their TFN and super fund already.
  - **An employee's browser tab says their name** (`generateMetadata` in the employee page; `cache` keeps it to one read of the document).
  - **One note at the foot of the window at a time** (`src/lib/one-toast.ts`): the Employees page's note and End of year reports' note used to sit on top of each other.
  - **The import's Next looks switched off until a file is chosen** (`aria-disabled`); a press still says "Choose your file first".
  - **Self-onboarding always says who to ask**: with no contact person on the invite, the top bar's "Need help?" says "Ask <business>." (`Help` in `SelfOnboardPage.tsx`; re-applied on the rewritten page when `main` was merged, 2026-12-10). A link that opens nothing has no business name, so it shows no help.
  - **The tab icon** is `src/app/icon.png`, a copy of `logo-mark.png`.
  - **Left as it is: the pay run screen still receives full TFNs.** Step 2 (TFN declaration) is where the TFN is typed and where the check-digit test shows every digit, as in the artifact. Hiding it means redesigning that step, which is the user's call.
- **Payroll addition: the Active employees panel and the Employees page** (user request 2026-12-01).
  - The business dashboard had an "Active employees" panel (employees with `inc !== false`) with "+ Add employee"; since the Overview redesign (2026-12-08) Add employee is in the masthead's New task menu, and since 2026-12-09 it opens the New employee page (`createEmployeeAction`). The old pop-up's form posted to `addEmployeeAction` (`src/app/employee-actions.ts`), which checks and adds the employee to the saved pay run document (`server/payroll/roster.ts`, tested in `tests/roster.test.ts`). With a run open, they join it and it goes back to draft.
  - The "Employees" tab opens `/o/[clientId]/employees` (`src/components/employees/`), redesigned on 2026-12-09 (see `.claude/rules/employees.md`). It lists every employee on file; New employee goes to the New employee page. A row that still needs a pay rate, a TFN or a super fund has a menu with Update (called Edit details until 2026-12-09; `updateEmployeeAction`). End employment and "Include in pay runs again", which set the include-in-new-pay-runs flag without touching an open run, are on the employee's own page. View-only people see the list only.
  - Employees have an optional `email` (2026-12-09), on the Add / Edit form.
  - Edit details saves the Add form's fields onto an employee (`updateEmployeeInState`). A blank TFN keeps the one on file; the form never receives the TFN, only its masked last three digits. A change to pay or TFN un-confirms them in an open pay run, which goes back to draft. "Update pay rates" (`checkPayRates`, `applyPayRates`, `updatePayRatesAction`; since 2026-12-10 a page of its own, see "Update pay rates is its own page" in `.claude/rules/employees.md`) sets a new salary or hourly rate for the employees ticked, with the same effect on an open run. All tested in `tests/roster.test.ts`.
  - The actions take a hidden `companyId` (the business id) and check `orgAccess`.
  - New businesses start with no employees (`emptyState()` in `server/payroll/sample-data.ts`, used by `loadState`; user decision 2026-12-01). "Reset sample data" still uses `defaultState()`.
- **Branding:** the app is **Accountant Genie Payroll** (package `ag-payroll`; renamed from TAXUP on 2026-12-02). The artifact still says "paysmith"; never port that name or TAXUP back.
- **Local ports:** `npm run dev` serves on 3001 because Accountant Genie uses 3000 (`APP_URL` and `NEXT_PUBLIC_AG_URL` in `.env`).
- **npm scripts** call `node node_modules/...` directly because the `&` in `payrollR&D` breaks the Windows `.bin` shims.

## Working with the user

- Chat in English (switched from Hinglish on 2026-12-01).

## Research

- ATO benchmark report (rules, not AI; an LLM never calculates a tax figure): `docs/research/ato-benchmarks.md`.
