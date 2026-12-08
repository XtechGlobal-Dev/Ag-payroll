import type { Metadata } from "next";
import { getSession, requireUser } from "@server/auth/dal";
import { lastOrganisationsSync, listFirmOrganisations, syncOrganisations, syncProblemText } from "@server/store/org-store";
import { BusinessDirectory } from "@/components/dashboard/BusinessDirectory";
import { businessRows } from "@/components/dashboard/business-rows";
import { AppShell } from "@/components/shell/AppShell";
import { refreshBusinessesAction } from "./business-actions";

export const metadata: Metadata = { title: "Businesses" };
export const dynamic = "force-dynamic";

const AG_URL = (process.env.NEXT_PUBLIC_AG_URL ?? "").replace(/\/$/, "");

/**
 * The firm's home in Payroll: its businesses, as in Accountant Genie (each one is an Accountant Genie client),
 * with how far each one's payroll has got. Businesses are added and edited in Accountant Genie.
 */
export default async function FirmHomePage() {
  const user = await requireUser("/");
  const session = (await getSession())!;
  let syncProblem: string | null = null;
  try {
    await syncOrganisations(session);
  } catch (error) {
    console.error("[payroll] business sync failed", error);
    syncProblem = syncProblemText(error);
  }
  const [items, syncedAt] = await Promise.all([listFirmOrganisations(user.firmId), lastOrganisationsSync(user.firmId)]);
  const active = items.filter((o) => !o.archived);
  const archived = items.filter((o) => o.archived);

  const employees = active.reduce((n, o) => n + o.employees, 0);

  return (
    <AppShell user={user} active="/" bare>
      <BusinessDirectory
        title="Businesses"
        sub={
          active.length ? (
            <>
              {user.firmName ? `${user.firmName} runs payroll for` : "Payroll for"} <b>{active.length === 1 ? "1 business" : `${active.length} businesses`}</b> with{" "}
              <b>{employees === 1 ? "1 employee" : `${employees} employees`}</b>.
            </>
          ) : (
            user.firmName || "Your firm's businesses from Accountant Genie."
          )
        }
        rows={businessRows(active, { viewOnly: user.readOnly })}
        archived={businessRows(archived, { viewOnly: true })}
        addHref={AG_URL ? `${AG_URL}/clients?new=1` : null}
        sync={{ at: syncedAt, refresh: refreshBusinessesAction }}
        emptyText="Add your first one in Accountant Genie. It appears here within a few minutes."
        notices={
          (syncProblem || user.readOnly) && (
            <>
              {syncProblem && <div className="msg warn">! {syncProblem}</div>}
              {user.readOnly && <div className="msg info">You can look at payroll but not change it (view only in Accountant Genie).</div>}
            </>
          )
        }
        foot="These are your firm's businesses in Accountant Genie. One you add or rename there appears here within a few minutes."
      />
    </AppShell>
  );
}
