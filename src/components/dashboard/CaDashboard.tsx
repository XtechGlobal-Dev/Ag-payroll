import type { SessionUser } from "@server/auth/dal";
import type { CompanyListItem } from "@server/auth/users";
import Link from "next/link";
import { formatAbn } from "@server/auth/validation";
import { ResendInviteButton } from "@/components/ca/CompanyForms";
import { Ring, SplitBar } from "@/components/dashboard/charts";
import { CardHead, StatTile } from "@/components/dashboard/parts";
import { AppShell } from "@/components/shell/AppShell";
import { Avatar } from "@/components/ui/badges";
import { BuildingIcon, SparkIcon } from "@/components/ui/icons";
import { COMPANY_STATUS } from "@/app/ca/status";

const day = (iso: string) => new Date(iso).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" });

/** CA home: client companies and onboarding. */
export function CaDashboard({ user, companies }: { user: SessionUser; companies: CompanyListItem[] }) {
  const count = (s: string) => companies.filter((c) => c.status === s).length;
  const active = count("active");
  const invited = count("invited");
  const expired = count("invite_expired");
  const onboarded = companies.length ? Math.round((active / companies.length) * 100) : 0;
  const pending = companies.filter((c) => c.status === "invited" || c.status === "invite_expired");
  const thisMonth = companies.filter((c) => new Date(c.created_at).getMonth() === new Date().getMonth() && new Date(c.created_at).getFullYear() === new Date().getFullYear()).length;

  return (
    <AppShell user={user} active="/ca" title="Dashboard" alerts={expired} alertsLabel="Invites expired">
      <div className="dash">
        <div className="dash-main">
          <section className="dcard hero">
            <div className="hero-figures">
              <div className="hero-label">
                <BuildingIcon />
                Client companies
              </div>
              <span className="bigmoney num">{companies.length}</span>
              <div className="hero-delta">
                <span className="up">+{thisMonth}</span> added this month
              </div>
              <dl className="hero-split">
                <div>
                  <dt>Practice</dt>
                  <dd>{user.firmName ?? "—"}</dd>
                </div>
                <div>
                  <dt>Signed in</dt>
                  <dd className="num">{active}</dd>
                </div>
              </dl>
            </div>
            <div className="hero-chart">
              <div className="hero-chart-top">
                <span className="muted small">Where your companies are in onboarding</span>
              </div>
              <SplitBar
                parts={[
                  { label: "Active", value: active, tone: "ok" },
                  { label: "Invite sent", value: invited, tone: "info" },
                  { label: "Invite expired", value: expired, tone: "warn" },
                ]}
              />
              <Link href="/ca/companies" className="btn btn-primary hero-cta">
                + Add a company
              </Link>
            </div>
          </section>

          <div className="stat-row">
            <StatTile label="Companies" href="/ca/companies" value={companies.length} note={`${thisMonth} added this month`} />
            <StatTile label="Active" href="/ca/companies" value={active} note="Have set their own password" tone={active ? "up" : undefined} />
            <StatTile label="Invites sent" href="/ca/companies" value={invited} note="Waiting for first sign in" />
            <StatTile label="Invites expired" href="/ca/companies" value={expired} note={expired ? "Resend so they can sign in" : "None, all good"} />
          </div>

          <section className="dcard">
            <CardHead title="Recent companies" href="/ca/companies" />
            <div className="table-wrap">
              <table className="table dtable">
                <thead>
                  <tr>
                    <th>Company</th>
                    <th>ABN</th>
                    <th>Contact</th>
                    <th>Added</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {companies.slice(0, 6).map((c) => (
                    <tr key={c.id}>
                      <td>
                        <Link href={`/ca/companies/${c.id}/payroll`} className="rowlink">
                          {c.name}
                        </Link>
                        <small>Open payroll →</small>
                      </td>
                      <td className="num nowrap">{formatAbn(c.abn) || <span className="muted">—</span>}</td>
                      <td>
                        {c.contact_name}
                        <small>{c.contact_email}</small>
                      </td>
                      <td className="nowrap">{day(c.created_at)}</td>
                      <td>
                        <span className={`badge ${COMPANY_STATUS[c.status].cls}`}>{COMPANY_STATUS[c.status].label}</span>
                      </td>
                    </tr>
                  ))}
                  {!companies.length && (
                    <tr>
                      <td colSpan={5} className="muted">
                        No companies yet. <Link href="/ca/companies">Add your first client →</Link>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        <aside className="dash-side">
          <section className="dcard">
            <CardHead title="Onboarding" icon={<SparkIcon />} extra={<span className={`badge ${pending.length ? "badge-amber" : "badge-green"}`}>{pending.length ? `${pending.length} pending` : "Up to date"}</span>} />
            <p className="dcard-text">
              {companies.length === 0
                ? "Add a client company. They get an email with a temporary password and choose their own at first sign in."
                : `${active} of ${companies.length} companies have signed in and set their own password.`}
            </p>
            <div className="score">
              <div>
                <span className="muted small">Signed in</span>
                <div className="score-v num">
                  {onboarded}
                  <small>%</small>
                </div>
              </div>
              <Ring value={onboarded} label="Companies signed in" />
            </div>
            <Link href="/ca/companies" className="btn-soft">
              Manage companies →
            </Link>
          </section>

          <section className="dcard">
            <CardHead title="Waiting on sign in" href="/ca/companies" />
            <ul className="dlist">
              {pending.slice(0, 6).map((c) => (
                <li key={c.id}>
                  <Avatar name={c.name} size={36} />
                  <span className="dlist-main">
                    <b>{c.name}</b>
                    <small>{c.status === "invite_expired" ? "Invite expired" : `Invited ${day(c.created_at)}`}</small>
                  </span>
                  <span className="dlist-val">
                    <ResendInviteButton companyId={c.id} />
                  </span>
                </li>
              ))}
              {!pending.length && <li className="muted small">Every company has signed in.</li>}
            </ul>
          </section>
        </aside>
      </div>
    </AppShell>
  );
}
