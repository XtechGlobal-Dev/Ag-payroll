/** Database jobs shared by `npm run dev` (setup.ts) and the db:* scripts. */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import type { NeonQueryFunction } from "@neondatabase/serverless";

type Sql = NeonQueryFunction<false, false>;

function readSchema(): { statements: string[]; hash: string } {
  const text = readFileSync(new URL("../../server/db/schema.sql", import.meta.url), "utf8");
  const statements = text
    .split(/^--> statement\s*$/m)
    .map((s) => s.trim())
    .filter((s) => s.replace(/--.*$/gm, "").trim().length > 0);
  return { statements, hash: createHash("sha256").update(text).digest("hex") };
}

/**
 * Applies server/db/schema.sql. Every statement is idempotent, and the file's hash is stored,
 * so an unchanged schema costs one query (that is what makes it cheap to run on every `npm run dev`).
 */
export async function migrate(sql: Sql, opts: { force?: boolean; log?: (line: string) => void } = {}): Promise<"up_to_date" | "applied"> {
  const { statements, hash } = readSchema();
  if (!opts.force) {
    try {
      const rows = await sql`SELECT value FROM schema_meta WHERE key = 'schema_sha256'`;
      if (rows[0]?.value === hash) return "up_to_date";
    } catch (err) {
      if ((err as { code?: string }).code !== "42P01") throw err; // 42P01 = table does not exist yet (first run)
    }
  }
  for (const [i, statement] of statements.entries()) {
    const first = statement.split("\n").find((l) => l.trim() && !l.trim().startsWith("--")) ?? "";
    opts.log?.(`[${i + 1}/${statements.length}] ${first.trim().slice(0, 70)}`);
    await sql.query(statement);
  }
  await sql`
    INSERT INTO schema_meta (key, value) VALUES ('schema_sha256', ${hash})
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`;
  return "applied";
}
