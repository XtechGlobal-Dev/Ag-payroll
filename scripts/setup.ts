/**
 * Runs automatically before `npm run dev` (npm's "predev" hook). Also: `npm run setup`.
 *  1. installs packages if any are missing
 *  2. creates .env from .env.example, adds new keys, generates AUTH_SECRET
 *  3. creates / updates the Neon tables (skipped when schema.sql has not changed)
 *  4. checks the Accountant Genie sign-in settings (people sign in with their Accountant Genie account)
 * Problems are printed as warnings; the dev server still starts.
 */
import { execSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const at = (p: string) => fileURLToPath(new URL(`../${p}`, import.meta.url));

const c = { dim: "\x1b[2m", green: "\x1b[32m", yellow: "\x1b[33m", red: "\x1b[31m", bold: "\x1b[1m", reset: "\x1b[0m" };
const ok = (msg: string) => console.log(`${c.green}✓${c.reset} ${c.dim}[setup]${c.reset} ${msg}`);
const info = (msg: string) => console.log(`  ${c.dim}[setup] ${msg}${c.reset}`);
function box(color: string, title: string, lines: string[]) {
  const bar = "─".repeat(66);
  console.log(`\n${color}┌${bar}\n│ ${c.bold}${title}${c.reset}${color}`);
  for (const l of lines) console.log(`│ ${c.reset}${l}${color}`);
  console.log(`└${bar}${c.reset}\n`);
}

/* ---------- 1. packages ---------- */
function ensurePackages() {
  const needed = ["next", "react", "@neondatabase/serverless"];
  const missing = needed.filter((p) => !existsSync(at(`node_modules/${p}/package.json`)));
  if (!missing.length) return ok("packages installed");
  info(`installing packages (missing: ${missing.join(", ")}) …`);
  execSync("npm install", { cwd: root, stdio: "inherit" });
  ok("packages installed");
}

/* ---------- 2. .env ---------- */
const KEY_LINE = /^\s*([A-Z0-9_]+)\s*=(.*)$/;

function ensureEnv() {
  const envPath = at(".env");
  const examplePath = at(".env.example");
  if (!existsSync(envPath)) {
    copyFileSync(examplePath, envPath);
    ok("created .env from .env.example");
  }
  let text = readFileSync(envPath, "utf8");
  const have = new Set(text.split(/\r?\n/).map((l) => KEY_LINE.exec(l)?.[1]).filter(Boolean));

  // New keys added to .env.example since this .env was made.
  const added: string[] = [];
  for (const line of readFileSync(examplePath, "utf8").split(/\r?\n/)) {
    const key = KEY_LINE.exec(line)?.[1];
    if (key && !have.has(key)) {
      text += `${text.endsWith("\n") ? "" : "\n"}${line}\n`;
      added.push(key);
    }
  }
  if (added.length) ok(`added to .env: ${added.join(", ")}`);

  const secret = /^AUTH_SECRET=(.*)$/m.exec(text)?.[1].trim() ?? "";
  if (secret.length < 32) {
    text = text.replace(/^AUTH_SECRET=.*$/m, `AUTH_SECRET=${randomBytes(32).toString("base64url")}`);
    ok("generated AUTH_SECRET in .env");
  }
  if (added.length || secret.length < 32) writeFileSync(envPath, text);
  process.loadEnvFile(envPath);
}

/* ---------- 3. database ---------- */
async function ensureDatabase() {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) {
    box(c.yellow, "Database not connected yet: Payroll cannot keep sessions or pay runs", [
      "1. Neon console → your project → Connect → copy the pooled connection string",
      "2. Paste it into .env as DATABASE_URL=postgresql://…",
      "3. Stop and run `npm run dev` again; the tables are created for you.",
    ]);
    return;
  }
  if (!/^postgres(ql)?:\/\//.test(url)) {
    box(c.yellow, "DATABASE_URL looks wrong", ["It should start with postgresql:// (copy it from Neon → Connect)."]);
    return;
  }

  const { neon } = await import("@neondatabase/serverless");
  const { migrate } = await import("./lib/db-tasks.ts");
  const result = await migrate(neon(url), { log: info });
  ok(result === "applied" ? "database tables created / updated" : "database tables up to date");
}

/* ---------- 4. Accountant Genie sign-in ---------- */
async function checkAccountantGenie() {
  const issuer = (process.env.AG_ISSUER || process.env.NEXT_PUBLIC_AG_URL || "http://localhost:3000").replace(/\/+$/, "");
  if (!process.env.AG_CLIENT_SECRET?.trim()) {
    box(c.yellow, "Accountant Genie sign-in not set up yet: nobody can sign in", [
      "In the Accountant Genie repo, register Payroll once (it prints the secret):",
      "  npm run oauth:client -- payroll --name Payroll --app payroll --redirect http://localhost:3001/auth/callback \\",
      "    --post-logout http://localhost:3001/ --backchannel http://localhost:3001/auth/backchannel-logout",
      "Then put AG_CLIENT_SECRET=… in this .env and restart `npm run dev`.",
    ]);
    return;
  }
  try {
    const res = await fetch(`${issuer}/.well-known/openid-configuration`, { signal: AbortSignal.timeout(4000) });
    if (res.ok) return ok(`Accountant Genie answering at ${issuer}`);
    box(c.yellow, `Accountant Genie at ${issuer} answered ${res.status}`, ["Sign-in needs its /.well-known/openid-configuration. Is it the feat/app-sso version?"]);
  } catch {
    box(c.yellow, `Accountant Genie isn't running at ${issuer}`, ["Start it first (npm run dev:app in the Accountant Genie repo); Payroll signs people in through it."]);
  }
}

/* ---------- run ---------- */
if (process.env.SKIP_SETUP === "1") {
  info("skipped (SKIP_SETUP=1)");
} else {
  try {
    ensurePackages();
    ensureEnv();
    if (process.env.SKIP_SETUP === "1") {
      info("skipped database step (SKIP_SETUP=1 in .env)");
    } else {
      await ensureDatabase();
    }
    await checkAccountantGenie();
  } catch (err) {
    const e = err as { message?: string; code?: string };
    box(c.red, "Setup step failed: the dev server will still start", [
      `${e.code ? `[${e.code}] ` : ""}${e.message ?? String(err)}`,
      "Fix it and restart `npm run dev`, or run `npm run setup` on its own.",
    ]);
  }
}
