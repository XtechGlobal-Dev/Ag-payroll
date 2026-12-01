/**
 * Applies server/db/schema.sql to Neon, even when it looks unchanged. Safe to run again.
 *   npm run db:migrate
 * (`npm run dev` already does this automatically when the schema file changes.)
 */
import { neon } from "@neondatabase/serverless";
import { migrate } from "./lib/db-tasks.ts";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set in .env. Copy the connection string from the Neon console (Connect → Connection string).");
  process.exit(1);
}

await migrate(neon(url), { force: true, log: (line) => console.log(line) });
console.log("Database is up to date.");
