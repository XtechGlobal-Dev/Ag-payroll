import Link from "next/link";
import type { Metadata } from "next";
import { requireUser } from "@server/auth/dal";
import { listCompaniesForCa } from "@server/auth/users";
import { formatAbn } from "@server/auth/validation";
import { AddCompanyForm, ResendInviteButton } from "@/components/ca/CompanyForms";
import { CardHead } from "@/components/dashboard/parts";
import { AppShell } from "@/components/shell/AppShell";
import { COMPANY_STATUS as STATUS } from "../status";

export const metadata: Metadata = { title: "Companies · TAXUP" };


export default async function CompaniesPage() {
  const user = await requireUser(["ca"]);
  const companies = await listCompaniesForCa(user.id);

  return (
    <AppShell user={user} active="/ca/companies" title="Companies">
      <div className="ca-grid">
        <section className="dcard">
          <CardHead title="Your client companies" extra={<span className="badge badge-grey">{companies.length}</span>} />
          {companies.length === 0 ? (
            <p className="dcard-text">No companies yet. Add your first client with the form; they get a sign-in email with a temporary password.</p>
          ) : (
            <div className="table-wrap">
              <table className="table dtable">
                <thead>
                  <tr>
                    <th>Company</th>
                    <th>ABN</th>
                    <th>Contact</th>
                    <th>Status</th>
                    <th>
                      <span className="sr">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {companies.map((c) => (
                    <tr key={c.id}>
                      <td>
                        <Link href={`/ca/companies/${c.id}/payroll`} className="rowlink">
                          {c.name}
                        </Link>
                      </td>
                      <td className="num nowrap">{formatAbn(c.abn) || <span className="muted">—</span>}</td>
                      <td>
                        {c.contact_name}
                        <small>{c.contact_email}</small>
                      </td>
                      <td>
                        <span className={`badge ${STATUS[c.status].cls}`}>{STATUS[c.status].label}</span>
                      </td>
                      <td className="r">
                        <span className="row-actions">
                          <Link href={`/ca/companies/${c.id}/employees`} className="btn btn-sm">
                            Employees
                          </Link>
                          <Link href={`/ca/companies/${c.id}/payroll`} className="btn btn-sm btn-primary">
                            Run payroll
                          </Link>
                          {(c.status === "invited" || c.status === "invite_expired") && <ResendInviteButton companyId={c.id} />}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
        <section className="dcard">
          <CardHead title="Add a company" />
          <AddCompanyForm />
        </section>
      </div>
    </AppShell>
  );
}
