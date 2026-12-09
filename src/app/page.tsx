import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getSession, requireUser } from "@server/auth/dal";
import { listFirmOrganisations, syncOrganisations, syncProblemText } from "@server/store/org-store";
import { AppShell } from "@/components/shell/AppShell";
import { LAST_ORG_COOKIE } from "@/components/shell/nav-types";

export const metadata: Metadata = { title: "Payroll" };
export const dynamic = "force-dynamic";

const AG_URL = (process.env.NEXT_PUBLIC_AG_URL ?? "").replace(/\/$/, "");

/**
 * Opening Payroll (user request 2026-12-09: the list of all businesses was removed). It goes straight to a
 * business, as Vercel, Render or Neon reopen the last project: the one last opened in this browser (the
 * `agp_last_org` cookie, written by the side bar), if it is still one of the person's businesses; otherwise the
 * firm's first business (A to Z, archived last). Switching is done with the chooser in each business's header.
 * A firm with no businesses yet sees how to add one in Accountant Genie.
 */
export default async function OpenPayrollPage() {
  const user = await requireUser("/");
  const session = (await getSession())!;
  let syncProblem: string | null = null;
  try {
    await syncOrganisations(session);
  } catch (error) {
    console.error("[payroll] business sync failed", error);
    syncProblem = syncProblemText(error);
  }
  const [items, jar] = await Promise.all([listFirmOrganisations(user.firmId), cookies()]);
  const last = jar.get(LAST_ORG_COOKIE)?.value;
  const target = items.find((o) => o.id === last) ?? items[0];
  if (target) redirect(`/o/${encodeURIComponent(target.id)}`);

  return (
    <AppShell user={user} active="/" bare>
      <main className="dir">
        <h1 className="sr">Payroll</h1>
        <div className="dir-notices">{syncProblem && <div className="msg warn">! {syncProblem}</div>}</div>
        <section className="dir-table">
          <div className="biz-empty">
            <b>No businesses yet.</b>
            <span>Add your first one in Accountant Genie. It appears here within a few minutes.</span>
            {AG_URL && <a href={`${AG_URL}/clients?new=1`}>Add a business in Accountant Genie</a>}
          </div>
        </section>
      </main>
    </AppShell>
  );
}
