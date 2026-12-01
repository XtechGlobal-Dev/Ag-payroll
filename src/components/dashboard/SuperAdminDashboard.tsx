import Link from "next/link";
import type { SessionUser } from "@server/auth/dal";
import type { CaListItem, CompanyWithCa } from "@server/auth/users";
import { formatAbn } from "@server/auth/validation";
import { Ring } from "@/components/dashboard/charts";
import { CardHead, StatTile } from "@/components/dashboard/parts";
import { AppShell } from "@/components/shell/AppShell";
import { Avatar } from "@/components/ui/badges";
import { SparkIcon } from "@/components/ui/icons";

const day = (iso: string) => new Date(iso).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" });

/** Super admin home: every CA and company on the platform. */
export function SuperAdminDashboard({ user, cas, companies }: { user: SessionUser; cas: CaListItem[]; companies: CompanyWithCa[] }) {
  const unverified = cas.filter((c) => !c.email_verified);
  const verifiedPct = cas.length ? Math.round(((cas.length - unverified.length) / cas.length) * 100) : 0;
  const perCa = cas.length ? Math.round((companies.length / cas.length) * 10) / 10 : 0;
  const now = new Date();
  const newThisMonth = cas.filter((c) => new Date(c.created_at).getMonth() === now.getMonth() && new Date(c.created_at).getFullYear() === now.getFullYear()).length;

  return (
    <AppShell user={user} active="/super-admin" title="Dashboard" alerts={unverified.length} alertsLabel="CAs not verified">
      <div className="dash">
        <div className="dash-main">
          <div className="stat-row">
            <StatTile label="Accountants (CA)" value={cas.length} note={`${newThisMonth} joined this month`} tone={newThisMonth ? "up" : undefined} />
            <StatTile label="Companies" value={companies.length} note="Across all practices" />
            <StatTile label="Companies per CA" value={perCa} note="Average" />
            <StatTile label="CAs not verified" value={unverified.length} note={unverified.length ? "Have not entered their code" : "All verified"} />
          </div>

          <section className="dcard">
            <CardHead title="Accountants (CA)" />
            <div className="table-wrap">
              <table className="table dtable">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Firm</th>
                    <th>Email</th>
                    <th className="r">Companies</th>
                    <th>Status</th>
                    <th>Joined</th>
                  </tr>
                </thead>
                <tbody>
                  {cas.length === 0 && (
                    <tr>
                      <td colSpan={6} className="muted">
                        No CAs have signed up yet.
                      </td>
                    </tr>
                  )}
                  {cas.map((c) => (
                    <tr key={c.id}>
                      <td>
                        <b>{c.name}</b>
                      </td>
                      <td>{c.firm_name}</td>
                      <td>{c.email}</td>
                      <td className="r num">{c.companies}</td>
                      <td>
                        {c.status === "suspended" ? (
                          <span className="badge badge-red">Suspended</span>
                        ) : c.email_verified ? (
                          <span className="badge badge-green">Verified</span>
                        ) : (
                          <span className="badge badge-amber">Email not verified</span>
                        )}
                      </td>
                      <td className="nowrap">{day(c.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="dcard">
            <CardHead title="Companies" />
            <div className="table-wrap">
              <table className="table dtable">
                <thead>
                  <tr>
                    <th>Company</th>
                    <th>ABN</th>
                    <th>Accountant</th>
                    <th>Contact email</th>
                    <th>Added</th>
                    <th>
                      <span className="sr">Payroll</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {companies.length === 0 && (
                    <tr>
                      <td colSpan={6} className="muted">
                        No companies yet.
                      </td>
                    </tr>
                  )}
                  {companies.map((c) => (
                    <tr key={c.id}>
                      <td>
                        <b>{c.name}</b>
                      </td>
                      <td className="num nowrap">{formatAbn(c.abn) || <span className="muted">—</span>}</td>
                      <td>
                        {c.ca_name}
                        {c.firm_name && <small>{c.firm_name}</small>}
                      </td>
                      <td>{c.contact_email}</td>
                      <td className="nowrap">{day(c.created_at)}</td>
                      <td className="r">
                        <Link href={`/super-admin/companies/${c.id}/payroll`} className="btn btn-sm">
                          View payroll
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        <aside className="dash-side">
          <section className="dcard">
            <CardHead title="Platform health" icon={<SparkIcon />} extra={<span className={`badge ${unverified.length ? "badge-amber" : "badge-green"}`}>{unverified.length ? `${unverified.length} unverified` : "All verified"}</span>} />
            <p className="dcard-text">
              {cas.length ? `${cas.length - unverified.length} of ${cas.length} accountants have verified their email.` : "No accountants have signed up yet."}
            </p>
            <div className="score">
              <div>
                <span className="muted small">CAs verified</span>
                <div className="score-v num">
                  {verifiedPct}
                  <small>%</small>
                </div>
              </div>
              <Ring value={verifiedPct} label="CAs verified" />
            </div>
          </section>

          <section className="dcard">
            <CardHead title="Newest accountants" />
            <ul className="dlist">
              {cas.slice(0, 5).map((c) => (
                <li key={c.id}>
                  <Avatar name={c.name} size={36} />
                  <span className="dlist-main">
                    <b>{c.name}</b>
                    <small>{c.firm_name ?? c.email}</small>
                  </span>
                  <span className="dlist-val">
                    <b className="num">{c.companies}</b>
                    <small>companies</small>
                  </span>
                </li>
              ))}
              {!cas.length && <li className="muted small">No accountants yet.</li>}
            </ul>
          </section>
        </aside>
      </div>
    </AppShell>
  );
}
