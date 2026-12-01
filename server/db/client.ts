import "server-only";
import { neon, type NeonQueryFunction } from "@neondatabase/serverless";
import { authEnv } from "@server/config/env";

let client: NeonQueryFunction<false, false> | undefined;

/** The Neon HTTP query function, created on first use. */
export function db(): NeonQueryFunction<false, false> {
  return (client ??= neon(authEnv.databaseUrl));
}

/** Tagged-template query with typed rows: query<UserRow>`SELECT … WHERE id = ${id}`. Values are always sent as parameters. */
export async function query<T>(strings: TemplateStringsArray, ...values: unknown[]): Promise<T[]> {
  return (await db()(strings, ...values)) as T[];
}

/** True when a Postgres error is a unique-key clash (for example an email that is already used). */
export function isUniqueViolation(err: unknown): boolean {
  return typeof err === "object" && err !== null && (err as { code?: string }).code === "23505";
}
