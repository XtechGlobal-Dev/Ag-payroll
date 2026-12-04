import type { Metadata } from "next";
import { getSession, requireUser } from "@server/auth/dal";
import { AgApiError, AgUnavailable } from "@server/auth/oidc";
import { listFirmOrganisations, syncOrganisations } from "@server/store/org-store";
import { BusinessTable } from "@/components/dashboard/BusinessTable";
import { CardHead } from "@/components/dashboard/parts";
import { AppShell } from "@/components/shell/AppShell";
import { BuildingIcon } from "@/components/ui/icons";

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
    syncProblem =
      error instanceof AgUnavailable
        ? "Accountant Genie can't be reached right now, so this list may be out of date."
        : error instanceof AgApiError && error.status === 403
          ? "Your Accountant Genie role can't read the firm's businesses."
          : "The list couldn't be refreshed from Accountant Genie, so it may be out of date.";
  }
  const items = await listFirmOrganisations(user.firmId);
  const active = items.filter((o) => !o.archived);
  const archived = items.filter((o) => o.archived);

  return (
    <AppShell user={user} active="/" crumbs={<>Payroll › <b>Businesses</b></>} title="Businesses" sub={user.firmName || undefined}>
      <div className="pagecol">
        {syncProblem && <div className="msg warn">! {syncProblem}</div>}
        {user.readOnly && <div className="msg info">You can look at payroll but not change it (view only in Accountant Genie).</div>}
        <section className="dcard">
          <CardHead title="Businesses" icon={<BuildingIcon />} extra={<span className="badge badge-blue num">{active.length}</span>} />
          <p className="dcard-text">
            Your firm&apos;s businesses from Accountant Genie. Open one to add its employees and run its payroll. To add or rename a business, do it in{" "}
            {AG_URL ? <a href={`${AG_URL}/clients`}>Accountant Genie</a> : "Accountant Genie"}; it appears here within a few minutes.
          </p>
          {active.length ? (
            <BusinessTable items={active} viewOnly={user.readOnly} />
          ) : (
            <p className="dcard-text">No businesses yet. Add one in Accountant Genie first.</p>
          )}
        </section>
        {archived.length > 0 && (
          <section className="dcard">
            <CardHead title="Archived in Accountant Genie" extra={<span className="badge badge-grey num">{archived.length}</span>} />
            <p className="dcard-text">Their payroll is kept and can be looked at, but not changed.</p>
            <BusinessTable items={archived} viewOnly />
          </section>
        )}
      </div>
    </AppShell>
  );
}
