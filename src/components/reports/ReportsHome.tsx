import Link from "next/link";
import { REPORT_GROUPS, REPORTS } from "@server/payroll";
import { Tile, type Tone } from "@/components/employees/PersonalFields";
import { Duo, type DuoName } from "@/components/ui/duo-icons";

const LOOK: Record<(typeof REPORT_GROUPS)[number], readonly [DuoName, Tone]> = { Pay: ["note", "blue"], Superannuation: ["wallet", "pink"], Employees: ["users", "violet"], Leave: ["sun", "amber"], Timesheets: ["clock", "green"] };

/**
 * The payroll reports (/o/[id]/reports; 2026-12-11, Xero's fifteen), each a card that opens its own page. A list like
 * Xero's, with stars, was tried the same day and the user asked for the cards back.
 */
export function ReportsHome({ companyId }: { companyId: string }) {
  return (
    <div className="emps lt">
      <section className="emp-panel" aria-labelledby="rp-title">
        <div className="emp-bar">
          <h2 id="rp-title">Payroll reports</h2>
        </div>
        <div className="ps-body">
          {REPORT_GROUPS.map((g) => (
            <div className="ps-part" key={g}>
              <h4>{g}</h4>
              <ul className="rp-grid">
                {REPORTS.filter((r) => r.group === g).map((r) => (
                  <li key={r.key}>
                    <Link href={`/o/${companyId}/reports/${r.key}`}>
                      <Tile icon={LOOK[g][0]} tone={LOOK[g][1]} />
                      <span className="ps-t">
                        <b>{r.name}</b>
                        <small>{r.about}</small>
                      </span>
                      <Duo name="next" size={16} stroke={2} />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <p className="emp-foot">Every report can be printed or downloaded as a CSV file.</p>
      </section>
    </div>
  );
}
