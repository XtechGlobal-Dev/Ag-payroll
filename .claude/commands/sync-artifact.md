---
description: Pull the latest Gross Pay Run artifact update into the TAXUP app
---

Sync this app with the "Gross Pay Run" artifact: https://claude.ai/artifact/557X4rvE7W3vgi15WyrXR9

Rules: read only. Never publish, edit or delete the artifact; another session owns it.

1. Artifact `read` the live version and note its version id.
2. Compare with the last row of `reference/SYNC.md`. If it is the same version, say "No new update" and stop.
3. Diff the new version against `reference/artifact-latest.html`. List what changed.
4. Port only those changes: rules and data into `server/`, screens and styles into `src/`. Keep the artifact's CSS class names. Keep the TAXUP theme (purple tokens at the top of `src/app/globals.css`, white `Sidebar`/`Topbar`): port structure and behaviour, and map any colour to the theme tokens instead of copying the artifact's hex values. The pay run screen lives at `/payroll`. Keep the TAXUP name; never bring back "paysmith".
5. Run `npm run typecheck` and `npm run build` and fix any errors.
6. Save the new version as `reference/artifact-latest.html` and add a row to `reference/SYNC.md` (date, version id, what was ported).
7. Report what was ported in a few lines.
