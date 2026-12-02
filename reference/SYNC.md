# Artifact sync log

Since 2026-12-02 the app copies the **"Gross Pay Run Classic"** artifact (https://claude.ai/artifact/F2KaBgna1ZoQfbTmz9F82G).
The artifact is read only from here: never publish to it.

`artifact-latest.html` is the version the code currently matches. To sync (or run `/sync-artifact`):

1. Read the live artifact, then diff it against `artifact-latest.html`.
2. Port only the changes into `server/` (rules, data) and `src/` (screens, styles). Keep the artifact's class names.
3. Run `npm run typecheck`, `npm test` and `npm run build`.
4. Replace `artifact-latest.html` with the new version and add a row below.

Branding: the app is **Accountant Genie Payroll** (renamed from TAXUP on 2026-12-02). The artifact still says "paysmith" (logo, comments, storage key). Never port that name back.
Look: Accountant Genie's theme (tokens at the top of `src/app/globals.css`); the artifact's colours and Classic's older page layout are not ported.

## Gross Pay Run Classic (F2KaBgna1ZoQfbTmz9F82G)

| Date (UTC) | Artifact version | What was ported |
|---|---|---|
| 2026-12-02 | 1796181873-d363 | Switched source to Classic. Ported: allowances (leading hand all-purpose, first aid, cold work = super; overtime meal, laundry with $6.25/week cap, vehicle = no super; company-wide rates in `settings.allowRates`), bonus types (performance, commission, Christmas = super; overtime-only = no super; fixed amount, % of salary, commission over threshold; months pro-rate), the salary check on `base0`, two rows on the step 3 super table, Bonuses/Allowances in the calculation and flow views, and Classic's sample seeds. Saved documents with a single `bonus` are upgraded on load (`upgradeState`); sample allowances are not added to saved data. Classic's summary strip and v4 header were not ported (dashboard card layout kept). Sample figures changed: Mia $3,160.30, Leo $1,885.00, Priya $2,108.00. |

## Earlier: Gross Pay Run (557X4rvE7W3vgi15WyrXR9), no longer synced

| Date (UTC) | Artifact version | What was ported |
|---|---|---|
| 2026-12-01 | 1796093720-1b14 | First port: pay runs page, Generate pay run pop-up, 7-step wizard (step 3 = where super applies), docked calculation & flow panel (drag, rail, employee picker), 5-step calculation view, KPI tiles, flow view. |
| 2026-12-01 | 1796094520-212c | Flow view steps open to show details (rows, "Open step n →", open/closed state saved in `pane.fopen`); flow panel opens and scrolls to the current step; employee chips above the wizard removed. |
| 2026-12-01 | 1796097962-7d59 | "+ Add employee" names new staff "New employee", "New employee 2"…; with a pay run it joins the run, selects the employee and opens step 1; a toast confirms the add. |
