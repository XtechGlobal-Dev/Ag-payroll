# Putting single sign-on on staging (after localhost testing)

Scope (user decision 2026-12-02): the work stops at M4. Test everything on localhost first, then push to staging. **Nothing goes to production**, and Phase 3 (PAYG, posting and so on) is not planned.

Fill in `<payroll-staging-url>` (for example `https://payroll-dev.accountantgenie.com.au`) and `<ag-staging-url>` (`https://dev.accountantgenie.com.au`) once you've chosen them.

## 1. Accountant Genie staging (repo `XtechGlobal-Dev/Accountant_Genie`)

1. **Code:** open a PR from `feat/app-sso` into `main` and merge it. Production gets nothing until someone syncs the fork, so don't sync it.
2. **Database:** the migration is `server/prisma/migrations/20261202000002_app_sign_in`. It only adds four tables, one column (`BillingPlan.apps`) and indexes.
   - If the staging database has migration history, staging's usual `db:deploy` applies it.
   - If `db:deploy` stops with **P3005**, the database is kept with `db push`, like your local one. Apply the file once from `server/`:
     `npx prisma db execute --file prisma/migrations/20261202000002_app_sign_in/migration.sql`
3. **Settings,** on every host that serves Accountant Genie. That's the address people use, plus the API host if `/api/v1` runs separately.
   - `OIDC_SIGNING_KEYS`: a **new** key from `npm run oidc:keygen`. Never reuse the local one.
   - `OIDC_ISSUER=<ag-staging-url>`: the address people use, not the API host.
   - `PAYROLL_BASE_URL=<payroll-staging-url>`
4. **Register Payroll** in the staging database. Run this with staging's `DATABASE_URL` in `server/.env`, or on the server:
   ```
   npm run oauth:client -- payroll --name Payroll --app payroll \
     --redirect <payroll-staging-url>/auth/callback \
     --post-logout <payroll-staging-url>/ \
     --backchannel <payroll-staging-url>/auth/backchannel-logout
   ```
   It prints `AG_CLIENT_SECRET` once. Keep it for step 2.4 below.
5. **Give test firms Payroll:** `npm run app:grant -- --firm <owner email> --app payroll --note "Staging test"` for each firm. Alternatively, put `payroll` in a plan's `BillingPlan.apps`.

## 2. Payroll staging (repo `XtechGlobal-Dev/Ag-payroll`)

1. **Code:** commit and push this repo, then create the staging deployment (Vercel or similar) from it.
2. **Database:** use its own Neon database or branch, not the local one. Create the tables once with `npm run db:migrate`, with that `DATABASE_URL` set. (The setup step only runs with `npm run dev`.)
3. **Port:** the host chooses the port; `npm start` doesn't fix it.
4. **Settings.** `NEXT_PUBLIC_*` values are built into the app, so set them before building.
   - `DATABASE_URL`: the staging Payroll database.
   - `AUTH_SECRET`: new and random, 32 or more characters.
   - `APP_URL=<payroll-staging-url>`
   - `NEXT_PUBLIC_AG_URL=<ag-staging-url>`
   - `AG_CLIENT_ID=payroll`
   - `AG_CLIENT_SECRET`: from step 1.4.
   - `AG_API_BASE_URL`: leave blank, unless `/api/v1/clients` only answers on a separate API host. In that case put that host here.
   - `NEXT_PUBLIC_SAVE_DEBOUNCE_MS=400`
   - Email, for the self-onboarding invite: `MAIL_FROM` and one of `SMTP_HOST` (with `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`), `SENDGRID_API_KEY` or `RESEND_API_KEY`. The names are Accountant Genie's, so staging's own mail values work here. Left blank, no email goes out: Send invite still works and shows the link to pass on by hand.

## 3. Check on staging (the same checks as on localhost)

1. Sign in to Accountant Genie. The sidebar has no firm-wide "Apps" menu.
2. Open a client in Accountant Genie. Its **Payroll** entry (tagged App) opens that business in Payroll in a new tab, already signed in, with no second sign-in.
3. Open a Payroll link while signed out. You see Accountant Genie's sign-in, then land back on that exact Payroll page.
4. **Sign out in Payroll.** Accountant Genie is signed out too.
5. **Sign out in Accountant Genie.** The next Payroll page asks you to sign in.
6. **A firm without Payroll** sees "Payroll isn't on your plan".
7. **A viewer, or a read-only "sign in as",** sees Payroll as view only.
