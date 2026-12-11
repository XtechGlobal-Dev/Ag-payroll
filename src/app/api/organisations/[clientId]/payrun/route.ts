import { orgAccess, type OrgAccess } from "@server/auth/access";
import { sessionForApi, type ActiveSession } from "@server/auth/dal";
import { isAppState, isStaleRun, keepServerOwned, logSave, losesReported, stateForBrowser, upgradeState } from "@server/payroll";
import { loadState, resetState, saveState } from "@server/store/payrun-store";

type Ctx = { params: Promise<{ clientId: string }> };
type Allowed = { session: ActiveSession; access: OrgAccess };

/**
 * Session + business access (server/auth/access-rules.ts). The firm's people may edit unless they are view
 * only; Accountant Genie staff may only read. Another firm's business is 404, never "forbidden".
 */
async function authorise(ctx: Ctx, write: boolean): Promise<Allowed | Response> {
  const session = await sessionForApi();
  if (!session) return Response.json({ error: "Sign in first." }, { status: 401 });
  const access = await orgAccess(session, (await ctx.params).clientId);
  if (!access) return Response.json({ error: "Business not found." }, { status: 404 });
  if (write && !access.canEdit) return Response.json({ error: "View only: this pay run cannot be changed from your account." }, { status: 403 });
  return { session, access };
}

/** GET: the business's saved pay run (no employees on first open), without what only the server keeps. */
export async function GET(_req: Request, ctx: Ctx) {
  const auth = await authorise(ctx, false);
  if (auth instanceof Response) return auth;
  return Response.json(stateForBrowser(await loadState(auth.access.id)));
}

/** PUT: save the whole pay run document. The invites and bank accounts stay as they are on file. */
export async function PUT(request: Request, ctx: Ctx) {
  const auth = await authorise(ctx, true);
  if (auth instanceof Response) return auth;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Body must be JSON." }, { status: 400 });
  }
  if (!isAppState(body)) {
    return Response.json({ error: "Body is not a pay run document (needs settings, emps, pane, view and step)." }, { status: 422 });
  }
  const saved = await loadState(auth.access.id);
  // confirmed, reopened or replaced in another tab: this one would undo that
  if (isStaleRun(body, saved)) return Response.json({ error: "This pay run was changed in another tab. Reload the page." }, { status: 409 });
  const next = keepServerOwned(upgradeState(body), saved);
  // what was reported to the ATO stays as it was paid
  if (losesReported(saved, next)) return Response.json({ error: "This pay run is reported to the ATO, so it can't be changed.", reported: true }, { status: 409 });
  logSave(saved, next, { now: new Date().toISOString(), who: auth.session.user.name || auth.session.user.email });
  await saveState(auth.access.id, next, auth.session.user.id);
  return Response.json({ ok: true });
}

/** DELETE: go back to the sample data. */
export async function DELETE(_req: Request, ctx: Ctx) {
  const auth = await authorise(ctx, true);
  if (auth instanceof Response) return auth;
  return Response.json(await resetState(auth.access.id, auth.session.user.id));
}
