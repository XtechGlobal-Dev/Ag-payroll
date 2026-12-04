import Link from "next/link";
import { formatAbn } from "@server/payroll";
import type { OrganisationListItem } from "@server/store/org-store";

const STATUS = {
  none: { cls: "badge-grey", label: "Not set up" },
  employees: { cls: "badge-blue", label: "Employees added" },
  draft: { cls: "badge-amber", label: "Pay run in draft" },
  gross: { cls: "badge-green", label: "Gross pay confirmed" },
} as const;

function statusOf(o: OrganisationListItem): keyof typeof STATUS {
  if (o.runStatus) return o.runStatus;
  return o.employees > 0 ? "employees" : "none";
}

const day = (iso: string) => new Date(iso).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" });

/**
 * The businesses list: name and ABN from Accountant Genie, payroll progress from Payroll. The whole row opens the
 * business (its name link is stretched over the row); the Employees and payroll buttons sit above it.
 */
export function BusinessTable({ items, showFirm = false, viewOnly = false }: { items: OrganisationListItem[]; showFirm?: boolean; viewOnly?: boolean }) {
  return (
    <div className="table-wrap">
      <table className="table dtable">
        <thead>
          <tr>
            <th>Business</th>
            {showFirm && <th>Firm</th>}
            <th>ABN</th>
            <th className="r">Employees</th>
            <th>Payroll</th>
            <th>
              <span className="sr">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {items.map((o) => {
            const s = STATUS[statusOf(o)];
            return (
              <tr key={o.id} className="bizrow">
                <td>
                  <Link href={`/o/${o.id}`} className="rowlink">
                    {o.name}
                  </Link>
                  <small>
                    {[o.entityType && o.entityType.charAt(0) + o.entityType.slice(1).toLowerCase().replace(/_/g, " "), o.state].filter(Boolean).join(" · ")}
                    {o.archived ? " · Archived in Accountant Genie" : ""}
                  </small>
                </td>
                {showFirm && <td>{o.firmName || <span className="muted">—</span>}</td>}
                <td className="num nowrap">{formatAbn(o.abn) || <span className="muted">—</span>}</td>
                <td className="r num">{o.employees}</td>
                <td>
                  <span className={`badge ${s.cls}`}>{s.label}</span>
                  {o.updatedAt && <small>Saved {day(o.updatedAt)}</small>}
                </td>
                <td className="r">
                  <span className="row-actions">
                    <Link href={`/o/${o.id}/employees`} className="btn btn-sm">
                      Employees
                    </Link>
                    <Link href={`/o/${o.id}/pay-runs`} className="btn btn-sm btn-primary">
                      {viewOnly || o.archived ? "View payroll" : o.hasPayroll ? "Run payroll" : "Set up payroll"}
                    </Link>
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
