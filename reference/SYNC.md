# Artifact sync log

The app copies the "Gross Pay Run" artifact (https://claude.ai/artifact/557X4rvE7W3vgi15WyrXR9).
The artifact is read only from here: never publish to it.

`artifact-latest.html` is the version the code currently matches. To sync:

1. Read the live artifact, then diff it against `artifact-latest.html`.
2. Port only the changes into `server/` (rules, data) and `src/` (screens, styles). Keep the artifact's class names.
3. Run `npm run typecheck` and `npm run build`.
4. Replace `artifact-latest.html` with the new version and add a row below.

Branding: the app is called **TAXUP** (renamed on 2026-12-01). The artifact still says "paysmith" (logo, comments, storage key). Never port that name back; keep TAXUP in the code.

| Date (UTC) | Artifact version | What was ported |
|---|---|---|
| 2026-12-01 | 1796093720-1b14 | First port: pay runs page, Generate pay run pop-up, 7-step wizard (step 3 = where super applies), docked calculation & flow panel (drag, rail, employee picker), 5-step calculation view, KPI tiles, flow view. |
| 2026-12-01 | 1796094520-212c | Flow view steps open to show details (rows, "Open step n →", open/closed state saved in `pane.fopen`); flow panel opens and scrolls to the current step; employee chips above the wizard removed. |
| 2026-12-01 | 1796097962-7d59 | "+ Add employee" names new staff "New employee", "New employee 2"…; with a pay run it joins the run, selects the employee and opens step 1; a toast confirms the add. |
