---
name: "source-command-sync-artifact"
description: "Pull the latest Gross Pay Run Classic artifact update into Accountant Genie Payroll"
---

# source-command-sync-artifact

Use this skill when the user asks to run the migrated source command `sync-artifact`.

## Command Template

Sync this app with the "Gross Pay Run Classic" artifact: https://Codex.ai/artifact/F2KaBgna1ZoQfbTmz9F82G
(source of truth since 2026-12-02; before that the app followed "Gross Pay Run", 557X4rvE7W3vgi15WyrXR9, which is no longer synced).

Rules: read only. Never publish, edit or delete the artifact.

1. Artifact `read` the live version and note its version id.
2. Compare with the last row of `reference/SYNC.md`. If it is the same version, say "No new update" and stop.
3. Diff the new version against `reference/artifact-latest.html`. List what changed.
4. Port only those changes: rules and data into `server/`, screens and styles into `src/`. Keep the artifact's CSS class names.
   - Keep the Accountant Genie look (tokens at the top of `src/app/globals.css`, navy `Sidebar`, white `Topbar`, dashboard card layout): port structure and behaviour, and map any colour to the theme tokens instead of copying the artifact's hex values. Classic's own layout pieces (summary strip, v4 header, no sidebar) go into the existing cards rather than replacing them.
   - Keep the engine pure (`server/payroll/engine.ts`): anything the artifact does to saved data on load (like `exInit`) goes into `upgradeState` in `server/payroll/state.ts`, and never adds sample data to a company's saved employees.
   - Keep the Payroll additions listed in AGENTS.md (leave balancing, flow accordion, employees page, empty new companies).
   - The app is "Accountant Genie Payroll"; never bring back "paysmith" or "TAXUP".
5. Run `npm run typecheck`, `npm test` and `npm run build` and fix any errors. A change to rates or the engine must keep the hand-worked figures in `tests/` passing; change a test only when the artifact's rule really changed, and say so.
6. Save the new version as `reference/artifact-latest.html` and add a row to `reference/SYNC.md` (date, version id, what was ported).
7. Report what was ported in a few lines.
