# Accountant Genie Payroll: project setup and single sign-on plan

> **Scope (user decision 2026-12-03, replacing the 2026-12-02 stop at M4):**
> - Every phase in the roadmap below is in scope. Each phase gets its own plan first; phase 3's is `docs/PHASE3.md`.
> - Outside APIs that haven't arrived yet go behind connectors with manual stand-ins (see the roadmap).
> - Test on localhost, then the user pushes to staging (`docs/STAGING.md`). Nothing goes to production.

## Context

This repo (`e:\PROJECTS\Ag-payroll`, GitHub `XtechGlobal-Dev/Ag-payroll`) becomes **Accountant Genie Payroll**: a separate app that plugs into Accountant Genie (AG) the way Xero's apps plug into Xero. It stays its own project and deployment for now.

- **One login, like Xero.** Someone signed in to AG is signed in to Payroll without seeing another sign-in screen. Signing out of either one signs out of both. Payroll knows the person, their firm and their role.
- **AG repos.**
  - Staging is `E:\PROJECTS\Accountant_Genie` (`XtechGlobal-Dev/Accountant_Genie`, Vercel, `dev.accountantgenie.com.au`).
  - Production is `E:\PROJECTS\Accountant_Genie_pro` (`xtechglobal/Accountant_Genie_pro`). It is a sync fork that deploys to Lightsail behind Caddy at `app.accountantgenie.com.au`.
  - **All AG changes go to the staging repo as PRs; production receives them through the existing fork sync. Never edit `Accountant_Genie_pro` directly.**
- **What AG has today** (from reading the code):
  - Login is custom: password plus a 6-digit email code, plus Google.
  - The session is a random token in a **host-only** `ledgerly_session` cookie, with its hash kept in a Postgres `Session` table (`server/src/core/session.ts`).
  - There is no SSO, OAuth provider, bearer-token API, return-to on sign-in, or app launcher.
  - One user belongs to one `Firm`. A firm's businesses are `Client` rows.
  - Production's database is on a private network. The marketing site (WordPress) runs on the bare `accountantgenie.com.au` domain.

### Decisions (user, 2026-12-02)
1. **Only firm staff sign in** (accountants, bookkeepers, using their AG accounts). Business-owner logins come later, once AG has client users.
2. **Look:** the name becomes "Accountant Genie Payroll", with AG's logo, colours (accent `#2563eb`, navy sidebar `#0b1739`, background `#f5f7fb`) and font (Plus Jakarta Sans). This replaces the TAXUP purple theme decided on 2026-12-01.
3. **The "Gross Pay Run Classic" artifact** (`https://claude.ai/artifact/F2KaBgna1ZoQfbTmz9F82G`, currently `1796181873-d363`) becomes the source of truth instead of `557X4rvE7W3vgi15WyrXR9`. Its layout is restyled to the app theme; only structure and behaviour are copied. It stays read-only, as before.
4. **Payroll is tied to the billing plan.** AG plan `features` are marketing text only (`server/src/modules/billing/plans.ts`), so AG needs a real app entitlement.

---

## How sign-in works

AG becomes the identity provider, the job `login.xero.com` does for Xero. It uses standard **OpenID Connect (authorization code + PKCE)**. Payroll is the first registered app, and any future app uses the same mechanism.

```
Browser ──► payroll.accountantgenie.com.au      (no Payroll session)
   │  302 to AG /oauth/authorize?client_id=payroll&code_challenge=…&state=…&nonce=…
   ▼
app.accountantgenie.com.au  ── AG session cookie present? ── no ─► /sign-in?next=… ─► (signs in) ─┐
   │ yes (or after sign-in) ◄───────────────────────────────────────────────────────────────────┘
   │  checks: app active, redirect_uri exact, firm entitled to Payroll
   │  302 back to payroll /auth/callback?code=…&state=…
   ▼
Payroll server ──► AG /oauth/token (server to server, client secret + PKCE verifier)
   ◄── id_token (who: user, firm, role, sid) + access token (10 min) + refresh token
Payroll creates its own host-only session cookie → page opens
```

| Situation | What happens |
|---|---|
| Signed in to AG, opens Payroll (a client's Payroll entry or a link) | Two quick redirects, no prompt. They land signed in. |
| Not signed in anywhere | AG's normal sign-in page (password plus code, or Google), then straight back to the Payroll page they asked for. |
| Signs out in Payroll | Payroll deletes its session and sends them to AG's end-session endpoint. AG signs out and tells every other app. |
| Signs out in AG, or the session ends: idle timeout, password reset, user deactivated, firm suspended | AG calls each app's back-channel logout URL straight away. A refresh token only works while the AG `Session` row exists, so even a missed call ends the Payroll session within 10 minutes. |
| AG staff "sign in as" (read-only impersonation) | The token carries `impersonated` and `read_only`. Payroll shows a banner and blocks edits. |
| Firm's plan doesn't include Payroll | AG shows a "Payroll isn't on your plan" page with a link to Billing, and never returns a code. |

**Why not share AG's cookie across subdomains:**
- A cookie set on `.accountantgenie.com.au` would also go to the WordPress marketing site.
- Staging (`dev.`) and production (`app.`) cookies would collide.
- Payroll would have to read AG's private production database.

OIDC has none of these problems, works on any hostname, and gives Payroll a scoped token for AG's API, which it needs to post journals.

### Who can do what in Payroll

| AG role | Payroll |
|---|---|
| OWNER, ADMIN, ACCOUNTANT, BOOKKEEPER | View and edit every business in their firm |
| STAFF | View and edit (to review later) |
| VIEWER, or read-only impersonation | View only |
| Platform SUPER_ADMIN / SUPPORT | View only, any firm, through `/admin` (replaces today's super-admin view) |

The firm always comes from the token and is never taken from the URL. A business from another firm returns 404.

---

## Workstream A: Accountant Genie changes (staging repo, PRs)

Follow AG's own rules:
- Modules have `schema.ts`, `repository.ts` and `service.ts` (`server/src/README.md`).
- Tenant-scoping rules in `.claude/skills/tenant-security/SKILL.md`.
- Prisma migrations in `server/prisma/migrations/`.
- Vitest unit, IDOR and database tests.

**A1. Identity provider module** (`server/src/modules/identity/`)
- **Prisma tables:**
  - `OAuthClient`: id such as `payroll`, name, `appKey`, `redirectUris[]`, `postLogoutRedirectUris[]`, `backchannelLogoutUri`, `secretHash`, active.
  - `OAuthAuthCode`: `codeHash` (unique), clientId, userId, **`sessionId` → `Session` on delete cascade**, redirectUri, codeChallenge, nonce, scope, `expiresAt` (60 s), consumedAt.
  - `OAuthRefreshToken`: `tokenHash` (unique), clientId, userId, **`sessionId` → `Session` on delete cascade**, scope, expiresAt, revokedAt, replacedById.
  - The cascade means any AG sign-out kills app refresh tokens at once.
- **Routes:**
  - `/.well-known/openid-configuration` and `/oauth/jwks`.
  - `/oauth/authorize`: uses `getSession()`. Requires PKCE S256 and an exact `redirect_uri`. Supports `prompt=none`. No consent screen for first-party apps.
  - `/oauth/token`: `authorization_code` and `refresh_token` grants. Refresh tokens rotate on every use, and reusing an old one revokes the whole chain. Rate-limited with `server/src/core/rate-limit.ts`.
  - `/oauth/userinfo` and `/oauth/end-session`.
- **Tokens:**
  - ES256 JWTs signed with keys from a new `OIDC_SIGNING_KEYS` env var (a JWK set holding the current and previous key, with `kid`), using the `jose` package.
  - id_token claims: `sub`, `email`, `name`, `firm_id`, `firm_name`, `role`, `platform_role`, `sid` (= `Session.id`), `impersonated`, `read_only`, `apps`.
- **Refresh runs the same checks as `readSession`** (`session.ts:107-201`): user deactivated, firm suspended or being deleted, session idle. It also touches `Session.lastSeenAt`, so working in Payroll keeps the AG session alive.
- **Audit:** an `APP_SIGNED_IN {clientId}` row through `recordAudit` (`server/src/core/audit.ts:325`).
- **App registration:** `npm run oauth:client -- payroll <redirect…>` creates or updates the client and prints its secret once.

**A2. Return-to on sign-in.**
- Add `?next=` to `/sign-in`. The allowlist accepts same-origin paths only (no scheme, no `//`).
- Thread it through the sign-in action, the email-code step, trusted-device sign-in and the Google `state` (`app/_features/auth/actions.ts`, `server/src/modules/auth/google.ts`) in place of `landingPath()` (`server/src/modules/auth/schema.ts:148`).

**A3. Single sign-out.**
- `destroySession` and `destroyAllSessions` (`session.ts:340-350`), plus the deactivate-user, suspend-firm and delete-firm paths, look up which apps hold refresh tokens for those sessions.
- They then queue a BullMQ job (`server/src/jobs/queue.ts`) that POSTs a signed `logout_token` (with `sid`) to each app's back-channel URL, retrying 3 times.
- `/oauth/end-session` validates `id_token_hint` and `post_logout_redirect_uri`, then reuses `service.signOut`.

**A4. App access to AG's API.**
- **`route()` wrapper** (`app/api/v1/_lib/handler.ts:127-164`) accepts `Authorization: Bearer <access token>`:
  - It checks the signature, `aud=ag-api` and expiry, then that the `sid` session still exists.
  - It builds the usual `Session` with `firmId` from the session row and the role read fresh from the database.
  - It requires **both** the scope and `can()`.
- **New read endpoints:**
  - `GET /api/v1/clients`: id, businessName, abn, entityType, state, paygWithholdingRegistered, archivedAt.
  - `GET /api/v1/clients/{id}/accounts`, using `listAccountOptions` (`accounts/service.ts:101`).
  - `GET /api/v1/clients/{id}/journals/{entryId}`, using `getJournal` (`ledger/service.ts:69`).
- **Scopes:** `clients:read`, `accounts:read`, `journals:write`.
- **Hardening.** With Payroll on a sibling subdomain, Payroll and AG count as the same site, so the browser sends AG's cookie on requests from Payroll pages. Cookie-authenticated `/api/v1` writes must therefore require JSON plus a same-origin `Origin` / `Sec-Fetch-Site` header. They don't check this today.

**A5. Ledger support for payroll journals** (used in phase 5, built here so the API is stable)
- Add `PAYROLL` to the journal source enum (`schema.prisma:1164`, `ledger/schema.ts:84`). Only app tokens with `journals:write` may use it.
- Add `externalId` with a unique key on (clientId, source, externalId), so posting the same pay run twice returns the existing entry.
- Add a reversal guard so payroll journals can be reversed only by Payroll, following the pattern at `ledger/service.ts:723-764`.
- Add a test that PAYROLL credits to 630 count at W2 (`reports/aggregate.ts:59-64`).

**A6. Payroll entitlement tied to billing.**
- `apps String[]` on `BillingPlan` (database catalog) and `apps` in the static `plans.ts`.
- `appEntitlements(firmId)` in `billing/service.ts`, worked out from the firm's live subscription plan.
- A `FirmAppGrant` table (platform console grant with expiry and an audit row) for pilots, trials and staging.
- `/oauth/authorize` and token refresh both check the entitlement.
- **Not decided yet:** how Payroll is priced (included in some plans, or a paid add-on per employee or per business). The switch is built now; the Stripe product is wired up once pricing is set.

**A7. Apps launcher in AG's shell.**
- A "Payroll" entry in each business's section (`clientEntries` in `app/_features/shell/components/app-shell.tsx`) that opens `${PAYROLL_BASE_URL}/o/{clientId}`. This is the only way in from AG.
- No firm-wide "Apps" menu. One was built on 2026-12-02 and removed on 2026-12-04 (user decision): Payroll always opens on a client.
- A new `PAYROLL_BASE_URL` env var.

**A8. Later, with posting (phase 5).** For businesses connected to Payroll, change the bank-coding rules (`reconcile/rules.ts:734-752`) to code wages to 824 Wages Payable and super to 822, instead of 600 and 610. This avoids counting wages twice. AG records the connection in a `ClientApp` row that Payroll sets.

---

## Workstream B: this repo

**B0. Project setup.**
- **Rename:** package becomes `ag-payroll`, the product "Accountant Genie Payroll", the logo AG's (`public/images/logo-*` from AG).
- **Rewrite CLAUDE.md:** branding, theme, routes, auth, and the artifact connection, which now points at Classic. Keep the "additions to the artifact's rules" list: leave balancing, flow accordion, Active employees and the employees page, new businesses start empty.
- **Switch syncing to Classic:**
  - Point `.claude/commands/sync-artifact.md` at the Classic URL.
  - Replace `reference/artifact-latest.html` with Classic.
  - Start a new section in `reference/SYNC.md` at `1796181873-d363`.
- **Env:**
  - Add `AG_ISSUER` (e.g. `http://localhost:3000` / `https://dev.accountantgenie.com.au`), `AG_CLIENT_ID=payroll`, `AG_CLIENT_SECRET` and `AG_API_BASE_URL`.
  - Keep `APP_URL` and `AUTH_SECRET` (cookie signing and refresh-token encryption).
  - Remove `SUPERADMIN_*` and `DEV_FIXED_OTP` once B2 lands.
  - The dev server moves to **port 3001**, because AG uses 3000.

**B1. AG look.**
- Change the tokens at the top of `src/app/globals.css` to AG's (`app/globals.css:148-206` in AG): colours, radii, shadows, navy sidebar.
- Fonts: Plus Jakarta Sans, with Geist for figures, in `src/app/layout.tsx`.
- Restyle the shell (`src/components/shell/Sidebar.tsx`, `Topbar.tsx`, `UserMenu.tsx`). Add a "← Accountant Genie" link, a business switcher and an Apps menu built from the `apps` claim.
- Keep the artifact's class names and the dashboard layout rule (header card, one summary card, step cards, sticky Calculation & flow card).
- Light theme only for now.

**B2. Swap local sign-in for AG sign-in.**
- **Add `server/auth/oidc.ts`.** It uses `jose`: `createRemoteJWKSet`, discovery cached in memory, the authorize URL with S256 PKCE, `state` and `nonce`, the code exchange, refresh, and checks of the id_token and logout_token (issuer, audience, nonce, expiry).
- **Add route handlers:**
  - `src/app/auth/login/route.ts`: puts `returnTo`, `state`, `nonce` and the verifier in a signed 10-minute cookie, `agp_oidc`.
  - `src/app/auth/callback/route.ts`
  - `src/app/auth/logout/route.ts` (POST, then on to AG's end-session)
  - `src/app/auth/backchannel-logout/route.ts` (POST; deletes local sessions with that `sid`)
- **Keep the session helpers and their signatures:** `createSession`, `getSessionUser`, `requireUser` and `userForApi` (`server/auth/session.ts`, `server/auth/dal.ts`). Pages barely change.
  - Sessions gain `ag_sid`, `ag_user_id`, the refresh token (AES-GCM encrypted), `access_expires_at` and `id_token`.
  - `getSessionUser` refreshes when the access token is under a minute from expiry. If refresh fails, the session is deleted and they go back through `/auth/login`, which comes straight back if AG is still signed in.
  - `SessionUser` becomes `{ agUserId, firmId, firmName, name, email, role, platformRole, readOnly, apps }`.
- **Proxy:** `src/proxy.ts` redirects to `/auth/login?returnTo=…`. `PUBLIC_PATHS` becomes `/auth/*`.
- **Delete:**
  - The `src/app/(auth)/*` pages and `actions.ts`, and `src/components/auth/*`.
  - `server/auth/otp.ts`, `password.ts`, the OTP and invite emails in `email.ts`, and the OTP parts of `tokens.ts`.
  - The password, lock and invite functions in `users.ts`, and the company-invite parts of `src/app/ca/companies/actions.ts` and `CompanyForms.tsx`.
  - `scripts/create-super-admin.ts` and the super-admin step in `scripts/setup.ts`.

**B3. Businesses come from AG.**
- **Data:** a business in Payroll is an AG `Client`. A local `organisations` row caches its name, ABN, state and archived flag. It is refreshed from `GET /api/v1/clients`, with a 5-minute cache, when the firm home page loads.
- **Access rules:** rewrite `server/auth/access.ts` to `orgAccess(user, clientId)`. It returns `org.ag_firm_id === user.firmId` with edit unless `readOnly`, or view-only for platform staff. Anything else gets a 404.
- **Routes:**
  - `/` is the firm home: the firm's businesses, each with payroll status and a "Set up payroll" button. This reuses `CaDashboard`.
  - `/o/[clientId]` is the business dashboard (`CompanyDashboard`).
  - `/o/[clientId]/pay-runs` is `PayrollApp`; `/o/[clientId]/employees` is the employees page.
  - `/admin` and `/admin/o/[clientId]/pay-runs` are view-only.
  - The API moves to `/api/organisations/[clientId]/payrun`.
  - `/ca/*`, `/super-admin/*`, `/payroll` and `/employees` redirect to the new routes.
- **Removed:** the "company" role and the CA's "Add a company". Businesses are created in AG.

**B4. Database** (`server/db/schema.sql`; Payroll's Neon database holds only test data so far, so confirm before dropping anything)
- **Drop:** `users`, `companies`, `otp_codes` and `password_reset_tokens`, and recreate `sessions`.
- **Add:**
  - `app_users`: `ag_user_id` as primary key, firm_id, email, name, role, last_seen_at.
  - `sessions`: as in B2.
  - `organisations`: `ag_client_id` as primary key, ag_firm_id, name, abn, state, archived, payroll_started_at, synced_at.
  - `payruns`: keyed by `organisation_id`, with `state jsonb` and `updated_by` holding the AG user id.
- `server/store/payrun-store.ts` keeps `loadState`, `saveState` and `resetState`, re-keyed by organisation.

**B5. Port Classic** (first sync from the new source)
- **Engine:**
  - Allowances (first aid and cold work count for super; meal, laundry with its cap, and vehicle km do not), editable company-wide in `settings.allowRates`.
  - Bonus types: performance, commission and Christmas count for super; overtime-only does not. Each can be a fixed amount, a % of annual pay, or commission above a threshold.
  - The leading hand all-purpose allowance (base + rate ÷ 38, which lifts every rate).
  - The salary check uses `base0`.
- **Files:** `server/payroll/types.ts`, `engine.ts` (stays pure), and the old-to-new upgrade of saved documents in `state.ts` (Classic's `exInit` changes the employee inside the calculation; we won't).
- **Screens:** the Allowances and Bonuses tables in `StepTimesheet.tsx`, two new rows in `StepSuper.tsx`, and the updated texts in `CalcView.tsx` and `FlowView.tsx`.
- **Seeds and tests:**
  - Update the seeds in `sample-data.ts`.
  - Add hand-worked tests in `tests/` for each allowance, bonus method and leading hand.
  - Change the sample regression figures in `tests/gross.test.ts` because the rule really changed: Mia $3,160.30, Leo $1,885.00, Priya $2,108.00, Zara unchanged at $1,425.00. Each one is checked by hand before it goes in.
- **Not ported:** Classic's layout pieces (summary strip, v4 header) go into the existing card layout rather than replacing it.

---

## Order of work

| Milestone | Scope | Depends on |
|---|---|---|
| **M1** | B0, B1, B5: renamed, AG look, Classic synced. The current local sign-in keeps working meanwhile. | none |
| **M2** | A1, A2, A3, A4, plus A6's `FirmAppGrant` and entitlement check (AG staging PRs) | none, can run alongside M1 |
| **M3** | B2, B3, B4: SSO end to end, locally and on staging | M2 merged to AG staging |
| **M4** | A7 launcher. Deploy Payroll staging, then production after the AG production sync. | M3 |

### Roadmap after setup (each gets its own plan)

In scope since 2026-12-03 (user decision).

**Outside APIs that haven't arrived yet.** Only three things need one. Each is built behind a connector with a manual stand-in, so the real API replaces the stand-in and nothing else changes:

| Needs | Phase | Stand-in until the API arrives |
|---|---|---|
| Posting the journal to Accountant Genie (`journals:write`) | 5 | The journal is saved as "Not posted", with a CSV to enter by hand. It posts once connected. |
| Super clearing house / SuperStream | 6 | Export the contribution file and mark it paid by hand |
| ATO STP lodgement (DSP registration and a sending service) | 7 | A "Ready to lodge" list; nothing is lodged |

- **No real pay runs until STP lodges.** Employers must report each pay through STP on or before payday, so until then Payroll is for testing and demos.
- **Each connector needs testing against its provider's test environment** once access arrives (for the ATO, EVTE).

- **Phase 3: PAYG withholding and super.** Planned in `docs/PHASE3.md`: port the artifact's step 8 (Schedule 1 scales 1–6, 47%/45% with no TFN, super at 12% of OTE with its due date, net pay), and move to the artifact's layout with Accountant Genie's theme.
  - Only what the artifact has is built (user decision 2026-12-03).
  - HELP/STSL, the maximum contribution base, salary sacrifice, the Schedule 5 bonus method and the other gaps are listed there as pending additions.
- **Phase 4: Pay run history in proper tables:** employees, pay runs, payslip lines, year-to-date totals, leave balances and accruals. The JSON document stays for the draft wizard.
- **Phase 5: Approve and post.**
  - Lock the run and post one journal to AG with `externalId` = the pay run id: Dr 600 gross, Dr 610 super, Cr 630 PAYG, Cr 822 super payable, Cr 824 net wages.
  - Payslips (PDF and email, within one working day).
  - An ABA bank file for net pay.
  - A8's bank-coding change.
- **Phase 6: Super payments** under Payday Super, which applies from 1 July 2026 (confirm current ATO rules before building), through a clearing house / SuperStream.
- **Phase 7: STP Phase 2 lodgement.** Needs ATO digital service provider registration and a sending service. Long lead time, so start the paperwork early.
- **Phase 8:** business-owner logins (needs AG client users), payroll tax by state, termination pays.

## Verification
- **Payroll:**
  - `npm run typecheck`, `npm test` and `npm run build`.
  - New tests: Classic's hand-worked figures; OIDC helpers (state, nonce and PKCE, id_token and logout_token checks against a local test JWKS); `orgAccess` (another firm's business gives 404, read-only blocks edits).
- **AG:**
  - Vitest unit and database tests: authorize, code exchange, refresh rotation and reuse detection, cascade on sign-out, back-channel job, bearer `route()` with scopes, PAYROLL journal idempotency, W2 includes PAYROLL.
  - New IDOR cases: a token for firm A cannot read firm B's clients or accounts.
  - AG CI must pass.
- **End to end, locally** (AG on :3000, Payroll on :3001):
  1. Sign in to AG, open a client and choose its Payroll entry: they land signed in on that business, with no prompt.
  2. Open a Payroll link while signed out: AG's sign-in page, then back to that exact page.
  3. Sign out in Payroll: AG is signed out too.
  4. Sign out in AG: the next Payroll request goes to sign-in.
  5. Deactivate the user or suspend the firm: the Payroll session ends at the next refresh.
  6. A firm without the entitlement sees "not on your plan".
  7. Read-only impersonation makes Payroll view-only.

## Open items (decided later, not blocking M1 to M3)
- Payroll hostnames for staging and production, and where production runs: a Caddy site block on the Lightsail server (Caddy refuses unknown hosts today, `infra/server/Caddyfile:3-19`) or Vercel.
- How Payroll is priced (A6).
- AG has no period lock. A payroll journal dated inside a finalised BAS period is only flagged.
- AG production may still have `AUTH_MASTER_CODE` set. Payroll inherits AG's sign-in, so confirm it's off.
- AG's `changePassword` says other browsers are signed out, but it appears not to call `destroyAllSessions` (`auth/service.ts:808`). Check this in A3 and fix it if so, because single sign-out depends on it.
- No commits or pushes until you ask.
