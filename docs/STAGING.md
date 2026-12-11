# Set up Payroll on staging

How to put Accountant Genie Payroll on the staging site and connect it to Accountant Genie, from start to finish. Allow about an hour.

Last updated: 11 December 2026.

**Before you start**

- **Staging only.** Nothing here goes to production. Don't press **Sync fork** on the production repository: it would release the sign-in work there too.
- **Use made-up employees.** Payroll doesn't encrypt tax file numbers or bank details in its database yet.
- **Never write a real key or database URL** in this file, in chat or in Git. Anything in `<angle brackets>` is for you to fill in.

**Contents**

1. [How it fits together](#1-how-it-fits-together)
2. [What you need](#2-what-you-need)
3. [Setup, step by step](#3-setup-step-by-step)
4. [Check that it works](#4-check-that-it-works)
5. [Keys and settings](#5-keys-and-settings)
6. [Common tasks later](#6-common-tasks-later)
7. [Fixing problems](#7-fixing-problems)

---

## 1. How it fits together

Payroll is a separate app. People sign in to it with their Accountant Genie account and open it from a client in Accountant Genie.

| Part | Runs on | Address or name |
|---|---|---|
| Accountant Genie (staging): pages | Vercel | `https://dev.accountantgenie.com.au` |
| Accountant Genie (staging): web service | Render | The address in `API_BASE_URL` on Accountant Genie's Vercel project |
| **Payroll (staging)** | Vercel, project `ag-payroll` | `https://payroll-dev.accountantgenie.com.au` |
| Payroll's database | Neon | Its own database, separate from Accountant Genie's |
| Web addresses (DNS) | Cloudflare | `accountantgenie.com.au` |

Code on GitHub: `XtechGlobal-Dev/Accountant_Genie` and `XtechGlobal-Dev/Ag-payroll`, both from the `main` branch.

---

## 2. What you need

**Access to:**

- **Vercel**, team XtecGlobal-Team, with permission to change Production variables
- **Render**, Accountant Genie's staging web service
- **Neon**, for Payroll's database and Accountant Genie's staging database URL
- **Cloudflare**, the DNS for `accountantgenie.com.au`
- **GitHub**, both repositories

**On your computer:** Git and Node.js 24. The commands below are for Windows PowerShell.

---

## 3. Setup, step by step

### Step 1. Get the code

Skip the `git clone` lines if you already have both folders, but run `git pull` in each.

```powershell
git clone https://github.com/XtechGlobal-Dev/Accountant_Genie.git
git clone https://github.com/XtechGlobal-Dev/Ag-payroll.git

cd Accountant_Genie
npm install
npm run generate --workspace @ledgerly/server

cd ..\Ag-payroll
npm install
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

### Step 2. Create Payroll's database

1. In **Neon**, create a new database for Payroll staging, in **Sydney** (`ap-southeast-2`).
2. Click **Connect** and copy the **pooled** URL (it has `-pooler` in it).
3. Create the tables, from the `Ag-payroll` folder:

```powershell
$env:DATABASE_URL = "<Payroll staging database URL>"
npm run db:migrate
Remove-Item Env:DATABASE_URL
```

It should end with **"Database is up to date."**

> The last line matters. Without it, later commands in the same window would still use the staging database.

### Step 3. Make the sign-in key

1. From the `Accountant_Genie` folder:

```powershell
npm run oidc:keygen
```

2. It prints `OIDC_SIGNING_KEYS='{"keys":[...]}'`. Copy **only** the `{"keys":[...]}` part, **without the single quotes**.
3. Add these settings:

| Where | Variable | Value |
|---|---|---|
| Vercel, Accountant Genie staging | `OIDC_SIGNING_KEYS` | The key you copied |
| Vercel, Accountant Genie staging | `PAYROLL_BASE_URL` | `https://payroll-dev.accountantgenie.com.au` |
| Render, Accountant Genie web service | `OIDC_SIGNING_KEYS` | **Exactly the same** key |
| Render, Accountant Genie web service | `OIDC_ISSUER` | `https://dev.accountantgenie.com.au` |

4. **Redeploy both.** Make sure Render deploys the latest `main`.
5. Open <https://dev.accountantgenie.com.au/oauth/jwks>. It should show a key, not an error.

Don't change `DATABASE_URL` on either of these. It points to Accountant Genie's own database.

### Step 4. Register Payroll with Accountant Genie

From the `Accountant_Genie` folder:

```powershell
$env:DATABASE_URL = "<Accountant Genie staging database URL>"
npm run oauth:client -- payroll --name Payroll --app payroll --redirect https://payroll-dev.accountantgenie.com.au/auth/callback --post-logout https://payroll-dev.accountantgenie.com.au/ --backchannel https://payroll-dev.accountantgenie.com.au/auth/backchannel-logout
Remove-Item Env:DATABASE_URL
```

It prints a **client secret, only once**. Save it: it becomes `AG_CLIENT_SECRET` in step 5.

### Step 5. Deploy Payroll on Vercel

1. Make a random secret for `AUTH_SECRET`:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

2. In Vercel, go to **Add New → Project** and import `XtechGlobal-Dev/Ag-payroll`. Leave the framework (Next.js) and build settings as they are.
3. Add these six variables for **Production**:

| Variable | Value | Type |
|---|---|---|
| `DATABASE_URL` | The Payroll database URL from step 2 | Secret |
| `AUTH_SECRET` | The random secret you just made | Secret |
| `AG_CLIENT_SECRET` | The client secret from step 4 | Secret |
| `AG_CLIENT_ID` | `payroll` | Config |
| `APP_URL` | `https://payroll-dev.accountantgenie.com.au` | Config |
| `NEXT_PUBLIC_AG_URL` | `https://dev.accountantgenie.com.au` | Config |

If Vercel warns "Keep This Value Private" on `NEXT_PUBLIC_AG_URL`, click **Change to Config**. It's only a public address. Keep the `NEXT_PUBLIC_` prefix.

4. Click **Deploy** and wait for **Ready**. If the project says "No Production Deployment", go to **Deployments → ⋯ → Create Deployment** and enter `main`.
5. Go to **Settings → Functions**, set the region to **Sydney (syd1)** and redeploy. The default is in the US, which makes pages slow.

Vercel calls this "Production". It only means this project's main deployment.

### Step 6. Add Payroll's web address

1. In Vercel, open **ag-payroll → Domains** and add `payroll-dev.accountantgenie.com.au`. Vercel shows a CNAME value.
2. In **Cloudflare → DNS → Add record**:

| Field | Value |
|---|---|
| Type | CNAME |
| Name | `payroll-dev` |
| Target | The value from Vercel |
| Proxy status | **DNS only** (grey cloud) |

3. Wait until Vercel shows the domain with a blue tick. The security certificate can take a few more minutes.

Sign-in only works on this address, not on `ag-payroll.vercel.app`.

### Step 7. Add Payroll to a plan

Every firm on the plan gets Payroll straight away.

1. Sign in to Accountant Genie staging as a super admin and open **Platform console → Plans & pricing**.
2. Click the pencil on a plan, or **New plan**.
3. Under **Apps**, tick **Includes Payroll** and save.

It works on plans firms are already on, and doesn't change the price. For an Enterprise plan, tick it on the proposal.

> **No Apps section?** This staging site doesn't have that update yet. Use the command below instead.

**For one firm only,** such as a firm with no plan, run this from the `Accountant_Genie` folder. Use the email of anyone in that firm:

```powershell
$env:DATABASE_URL = "<Accountant Genie staging database URL>"
npm run app:grant -- --firm <email> --app payroll
Remove-Item Env:DATABASE_URL
```

It should print **"(firm name) may now use payroll."** You only do this once per firm.

---

## 4. Check that it works

**Quick check.** All three should print `200`:

```powershell
curl.exe -s -o NUL -w '%{http_code}\n' https://dev.accountantgenie.com.au/oauth/jwks
curl.exe -s -o NUL -w '%{http_code}\n' https://payroll-dev.accountantgenie.com.au/auth/status
curl.exe -s -o NUL -w '%{http_code}\n' -H 'Cookie: agp_session=test' https://payroll-dev.accountantgenie.com.au/auth/status
```

| Line | What it checks | If it isn't 200 |
|---|---|---|
| 1 | The sign-in key | Redo step 3 |
| 2 | Payroll is online | Check steps 5 and 6 |
| 3 | Payroll's database | `500` means the tables or the database URL are wrong: redo step 2, then check `DATABASE_URL` in step 5 |

**Full check, in the browser:**

- [ ] In Accountant Genie staging, open a client. Its menu has a **Payroll** entry.
- [ ] Click it. Payroll opens on that client in a new tab, with no second sign-in.
- [ ] Open a Payroll link while signed out. You sign in to Accountant Genie, then land on that same Payroll page.
- [ ] Sign out in Payroll. Accountant Genie is signed out too.
- [ ] Sign out in Accountant Genie. The next Payroll page asks you to sign in.
- [ ] A firm without access sees "Payroll isn't on your plan".
- [ ] A viewer, or a read-only "sign in as", can look but not change anything.

---

## 5. Keys and settings

### Secrets

Keep a copy in a password manager.

| Secret | Where it comes from | Where it's stored | If you change it |
|---|---|---|---|
| `OIDC_SIGNING_KEYS` | `npm run oidc:keygen` (step 3) | Vercel **and** Render, Accountant Genie | Must be the same in both. Redeploy both |
| `AG_CLIENT_SECRET` | Printed once by `oauth:client` (step 4) | Vercel, Payroll | Running `oauth:client` again makes a new one and the old one stops at once |
| `AUTH_SECRET` | The `node -e` command (step 5) | Vercel, Payroll | Signs everyone out of Payroll |
| `DATABASE_URL` (Payroll) | Neon (step 2) | Vercel, Payroll | Redeploy Payroll |
| `DATABASE_URL` (Accountant Genie) | Neon | Already on Vercel and Render | Leave it alone. You only use it in PowerShell for steps 4 and 7 |

After changing any variable, **redeploy** that project.

### Optional settings for Payroll

Add these on Payroll's Vercel project only if you need them.

| Variable | What it's for |
|---|---|
| `MAIL_FROM`, plus one of `SENDGRID_API_KEY`, `RESEND_API_KEY` or the `SMTP_` settings | Emailing employee invites. Use the same values as Accountant Genie staging. Without them, Payroll shows the invite link to send by hand |
| `AG_API_BASE_URL`, `AG_ISSUER` | Leave these out. They aren't needed on staging |

---

## 6. Common tasks later

**Release new Payroll code:** push to `main` on GitHub. Vercel deploys it automatically.

**Update the database after `server/db/schema.sql` changes:** run step 2, part 3 again. It's safe to repeat.

**Add Payroll to a plan, or take it off:** step 7. Taking it off stops every firm on that plan from opening Payroll, except a firm given it by command. Nothing in Payroll is deleted.

**Give Payroll to single firms, outside their plan,** from the `Accountant_Genie` folder:

```powershell
$env:DATABASE_URL = "<Accountant Genie staging database URL>"

npm run app:list                                                            # see which firms were given it
npm run app:grant -- --firm <email> --app payroll                           # give it
npm run app:grant -- --firm <email> --app payroll --until 2027-03-31        # give it until a date
npm run app:revoke -- --firm <email> --app payroll                          # take it away

npm run oauth:client -- --list                                              # see how Payroll is registered

Remove-Item Env:DATABASE_URL
```

**Replace the sign-in key without signing anyone out:** put the new key first in the `keys` list and keep the old one second. Remove the old one after an hour.

---

## 7. Fixing problems

| What you see | Why | Fix |
|---|---|---|
| **This site can't be reached** (`DNS_PROBE_FINISHED_NXDOMAIN`) | The web address is missing, or your router remembers it as missing | Do step 6. If it's done, wait 30 minutes, or in Chrome turn on **Use secure DNS → Cloudflare (1.1.1.1)** |
| **A security or SSL error** just after adding the domain | The certificate isn't ready | Wait a few minutes |
| **Payroll isn't on your plan** | The firm's plan doesn't include Payroll, or the firm has no plan | Do step 7 |
| **HTTP ERROR 500** on `/auth/callback` | Payroll's database isn't working, or `AG_CLIENT_SECRET` is missing | Run the quick check in part 4. The exact reason is in **Vercel → ag-payroll → Logs**, starting `[auth] callback:` |
| **This sign-in link has expired** | The page was reloaded, or it took too long | Open Payroll again from the client |
| **Accountant Genie refused the sign-in** (`invalid_client`) | `AG_CLIENT_SECRET` is wrong or old | Run step 4 again, update the secret in Vercel and redeploy |
| **Accountant Genie isn't answering** | Usually the sign-in key is missing or was pasted with quotes | Redo step 3 |
| **This app is not registered with Accountant Genie** | Payroll isn't registered in that database | Do step 4 with the right database URL |
| **This app's return address is not registered** | The address doesn't match exactly | Check `APP_URL`, then run step 4 again |
| **No Payroll entry** in the client's menu | The firm has no access, or `PAYROLL_BASE_URL` is missing | Do step 7, then check step 3 and redeploy Accountant Genie |
| **`.env: not found`** when running a command | There's no settings file in the folder yet | Run the last line of step 1 |
| **No one with that email** from `app:grant` | Wrong email, or the wrong database URL | Check both |
| **`P3005`** when Accountant Genie deploys its database | That database has no migration history | From Accountant Genie's `server` folder, run once: `npx prisma db execute --file prisma/migrations/20261202000002_app_sign_in/migration.sql` |
| **Pages are slow** | Payroll is running in the US | Set the region to Sydney (step 5, part 5) and redeploy |
