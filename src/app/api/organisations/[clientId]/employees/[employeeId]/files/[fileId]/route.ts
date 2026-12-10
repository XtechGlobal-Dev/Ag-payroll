import { fileAccess } from "@server/auth/file-access";
import { deleteFile, readFile } from "@server/store/file-store";

type Ctx = { params: Promise<{ clientId: string; employeeId: string; fileId: string }> };

/** GET: download a file. It is always saved, never shown in the page, so nothing in it can run here. */
export async function GET(_req: Request, ctx: Ctx) {
  const params = await ctx.params;
  const allowed = await fileAccess(params, false);
  if (allowed instanceof Response) return allowed;
  const file = await readFile(allowed.orgId, allowed.employeeId, params.fileId);
  if (!file) return Response.json({ error: "File not found." }, { status: 404 });
  return new Response(new Uint8Array(file.content), {
    headers: {
      "Content-Type": file.type,
      "Content-Disposition": `attachment; filename="${file.name.replace(/[^\x20-\x7e]|["\\]/g, "_")}"; filename*=UTF-8''${encodeURIComponent(file.name)}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}

/** DELETE: take a file off an employee. Only people who may edit the business. */
export async function DELETE(_req: Request, ctx: Ctx) {
  const params = await ctx.params;
  const allowed = await fileAccess(params, true);
  if (allowed instanceof Response) return allowed;
  await deleteFile(allowed.orgId, allowed.employeeId, params.fileId);
  return Response.json({ ok: true });
}
