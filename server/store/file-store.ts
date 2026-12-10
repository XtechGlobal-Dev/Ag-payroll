import "server-only";
import { query } from "@server/db/client";
import type { EmployeeFileRow } from "../payroll";

/**
 * Files on an employee's page (table `employee_files`). Callers check access to the business first
 * (server/auth/file-access.ts). Every query names the business, so an id from another one finds nothing.
 */

/** The table arrives with `npm run dev` or `npm run db:migrate`; until then there is nowhere to keep files. */
export const isMissingTable = (err: unknown): boolean => typeof err === "object" && err !== null && (err as { code?: string }).code === "42P01";

interface Row {
  id: string;
  name: string;
  size: number;
  uploaded_by: string;
  uploaded_at: string | Date;
}

/** Newest first; null when the table isn't there yet. */
export async function listFiles(orgId: string, employeeId: string): Promise<EmployeeFileRow[] | null> {
  try {
    const rows = await query<Row>`SELECT id, name, size, uploaded_by, uploaded_at FROM employee_files WHERE organisation_id = ${orgId} AND employee_id = ${employeeId} ORDER BY uploaded_at DESC`;
    return rows.map((r) => ({ id: r.id, name: r.name, size: Number(r.size), by: r.uploaded_by, at: new Date(r.uploaded_at).toISOString() }));
  } catch (err) {
    if (isMissingTable(err)) return null;
    throw err;
  }
}

export async function addFile(orgId: string, employeeId: string, f: { id: string; name: string; type: string; content: Buffer; by: string }): Promise<void> {
  await query`
    INSERT INTO employee_files (id, organisation_id, employee_id, name, type, size, content, uploaded_by)
    VALUES (${f.id}, ${orgId}, ${employeeId}, ${f.name}, ${f.type}, ${f.content.length}, decode(${f.content.toString("base64")}, 'base64'), ${f.by})`;
}

export async function readFile(orgId: string, employeeId: string, id: string): Promise<{ name: string; type: string; content: Buffer } | null> {
  const rows = await query<{ name: string; type: string; data: string }>`SELECT name, type, encode(content, 'base64') AS data FROM employee_files WHERE organisation_id = ${orgId} AND employee_id = ${employeeId} AND id = ${id}`;
  return rows[0] ? { name: rows[0].name, type: rows[0].type, content: Buffer.from(rows[0].data, "base64") } : null;
}

export async function deleteFile(orgId: string, employeeId: string, id: string): Promise<void> {
  await query`DELETE FROM employee_files WHERE organisation_id = ${orgId} AND employee_id = ${employeeId} AND id = ${id}`;
}

/** Everything kept for a deleted employee. Never stops the delete: the files can't be reached without them. */
export async function deleteFilesOf(orgId: string, employeeId: string): Promise<void> {
  try {
    await query`DELETE FROM employee_files WHERE organisation_id = ${orgId} AND employee_id = ${employeeId}`;
  } catch (err) {
    if (!isMissingTable(err)) console.error("[payroll] a deleted employee's files were not removed", err);
  }
}
