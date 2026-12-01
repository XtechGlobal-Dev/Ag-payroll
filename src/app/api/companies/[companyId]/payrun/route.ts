import { companyAccess, type CompanyAccess } from "@server/auth/access";
import { getSessionUser, type SessionUser } from "@server/auth/dal";
import { isAppState } from "@server/payroll";
import { loadState, resetState, saveState } from "@server/store/payrun-store";

type Ctx = { params: Promise<{ companyId: string }> };
type Allowed = { user: SessionUser; access: CompanyAccess };

/** Session + company access. Company users and their CA may edit; the super admin may only read. */
async function authorise(ctx: Ctx, write: boolean): Promise<Allowed | Response> {
  const user = await getSessionUser();
  if (!user) return Response.json({ error: "Sign in first." }, { status: 401 });
  if (user.mustChangePassword) return Response.json({ error: "Choose your own password first." }, { status: 403 });
  const access = await companyAccess(user, (await ctx.params).companyId);
  if (!access) return Response.json({ error: "Company not found." }, { status: 404 });
  if (write && !access.canEdit) return Response.json({ error: "View only: this pay run cannot be changed from your account." }, { status: 403 });
  return { user, access };
}

/** GET: the company's saved pay run (sample data on first open). */
export async function GET(_req: Request, ctx: Ctx) {
  const auth = await authorise(ctx, false);
  if (auth instanceof Response) return auth;
  return Response.json(await loadState(auth.access.companyId));
}

/** PUT: save the whole pay run document. */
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
  await saveState(auth.access.companyId, body, auth.user.id);
  return Response.json({ ok: true });
}

/** DELETE: go back to the sample data. */
export async function DELETE(_req: Request, ctx: Ctx) {
  const auth = await authorise(ctx, true);
  if (auth instanceof Response) return auth;
  return Response.json(await resetState(auth.access.companyId, auth.user.id));
}
