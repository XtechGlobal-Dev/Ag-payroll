import type { ReactNode } from "react";
import { getSession } from "@server/auth/dal";
import { orgAccess } from "@server/auth/access";
import { summariseRun } from "@server/payroll";
import { loadState } from "@server/store/payrun-store";
import { menuUser } from "@/components/shell/menu-user";
import { shellNav } from "@/components/shell/shell-data";
import { ShellFrame } from "@/components/shell/ShellFrame";

/**
 * The frame of every page of one business. It is not the guard: each page still checks the sign-in and the business
 * itself (`requireOrg`), since a layout isn't run again when moving between its pages. Someone who may not be here
 * gets no frame, and the page sends them to sign in or says not found.
 */
export default async function BusinessLayout({ children, params }: { children: ReactNode; params: Promise<{ clientId: string }> }) {
  const { clientId } = await params;
  const session = await getSession();
  const access = session ? await orgAccess(session, clientId) : null;
  if (!session || !access) return children;
  const [nav, state] = await Promise.all([shellNav(session.user, `/o/${access.id}`, { id: access.id, name: access.name }), loadState(access.id)]);
  return (
    <ShellFrame nav={nav} user={menuUser(session.user)} canEdit={access.canEdit} alerts={summariseRun(state).attention}>
      {children}
    </ShellFrame>
  );
}
