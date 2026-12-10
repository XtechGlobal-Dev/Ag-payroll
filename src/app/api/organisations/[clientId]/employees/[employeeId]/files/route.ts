import { randomUUID } from "node:crypto";
import { fileAccess } from "@server/auth/file-access";
import { checkFile, FILE_MAX_BYTES } from "@server/payroll";
import { addFile, isMissingTable } from "@server/store/file-store";

type Ctx = { params: Promise<{ clientId: string; employeeId: string }> };

/** POST: keep one file (form field `file`) for an employee. Only people who may edit the business. */
export async function POST(request: Request, ctx: Ctx) {
  const allowed = await fileAccess(await ctx.params, true);
  if (allowed instanceof Response) return allowed;
  // turned away before the body is read; the form around the file adds a little
  if (Number(request.headers.get("content-length") ?? 0) > FILE_MAX_BYTES + 64 * 1024) return Response.json({ error: "That file is too big." }, { status: 413 });
  let file: unknown;
  try {
    file = (await request.formData()).get("file");
  } catch {
    return Response.json({ error: "No file was sent." }, { status: 400 });
  }
  if (!(file instanceof File)) return Response.json({ error: "No file was sent." }, { status: 400 });
  const checked = checkFile(file.name, file.size);
  if (!checked.ok) return Response.json({ error: checked.error }, { status: 422 });
  try {
    const id = randomUUID();
    await addFile(allowed.orgId, allowed.employeeId, { id, name: checked.name, type: checked.type, content: Buffer.from(await file.arrayBuffer()), by: allowed.who });
    return Response.json({ id });
  } catch (err) {
    if (isMissingTable(err)) return Response.json({ error: "Files aren't set up on this server yet: its database needs an update." }, { status: 503 });
    throw err;
  }
}
