import "server-only";
import { loadState } from "@server/store/payrun-store";
import { orgAccess } from "./access";
import { sessionForApi } from "./dal";

/**
 * Who may reach an employee's files: anyone from the firm who may open the business, and to add or delete one,
 * anyone who may edit it. Accountant Genie staff looking in from outside see the page but not the documents. An
 * employee who isn't on file has none.
 */
export async function fileAccess(params: { clientId: string; employeeId: string }, write: boolean): Promise<{ orgId: string; employeeId: string; who: string } | Response> {
  const session = await sessionForApi();
  if (!session) return Response.json({ error: "Sign in first." }, { status: 401 });
  const access = await orgAccess(session, params.clientId);
  if (!access) return Response.json({ error: "Business not found." }, { status: 404 });
  if (write ? !access.canEdit : access.viaStaff) return Response.json({ error: "Your account can't do that with this business's files." }, { status: 403 });
  const state = await loadState(access.id);
  if (!state.emps.some((e) => e.id === params.employeeId)) return Response.json({ error: "Employee not found." }, { status: 404 });
  return { orgId: access.id, employeeId: params.employeeId, who: session.user.name || session.user.email };
}
