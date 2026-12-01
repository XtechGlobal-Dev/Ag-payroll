/**
 * Creates a super admin login (there is no sign up page for this role).
 *   npm run db:create-super-admin -- you@example.com "Your Name"
 * (`npm run dev` does this automatically from SUPERADMIN_EMAIL when there is no super admin yet.)
 */
import { neon } from "@neondatabase/serverless";
import { createSuperAdmin } from "./lib/db-tasks.ts";

const url = process.env.DATABASE_URL;
const [email = "", ...nameParts] = process.argv.slice(2);

if (!url) {
  console.error("DATABASE_URL is not set in .env.");
  process.exit(1);
}

const result = await createSuperAdmin(neon(url), email, nameParts.join(" "));
if (!result.ok) {
  console.error(`${result.reason}\nUsage: npm run db:create-super-admin -- you@example.com "Your Name"`);
  process.exit(1);
}
console.log(`\nSuper admin created.\n  Email:              ${result.email}\n  One-time password:  ${result.password}\n\nSign in at /login; you will be asked to choose your own password.\n`);
