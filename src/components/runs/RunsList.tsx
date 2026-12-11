"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { dayMonthYear, leaveDates, money, periodName, taxYearLabel, taxYearOf, type RunRow } from "@server/payroll";
import { payRunAction, stpAction } from "@/app/employee-actions";
import { Ask, Day, Empty, Pick, Problem, useOp } from "@/components/employees/tabs/kit";
import { RowMenu } from "@/components/leave/leave-kit";
import { FileDialog } from "@/components/stp/FileDialog";
import { ReportDialog } from "@/components/stp/ReportDialog";
import { Duo } from "@/components/ui/duo-icons";
import { Pager } from "@/components/ui/Pager";
import { cutPage, PAGE_SIZES, type PageSize } from "@/lib/paging";
import { useToast } from "@/lib/use-toast";
import type { FormState } from "@/lib/form-state";
import { MenuButton } from "./parts";

type Tab = "all" | "draft" | "unfiled" | "late";
const TABS: readonly (readonly [Tab, string])[] = [["all", "All pay runs"], ["draft", "Draft"], ["unfiled", "Not reported"], ["late", "Overdue"]];

/** Reported to the ATO on or before pay day; after it, it is late. */
export const isLate = (r: Pick<RunRow, "status" | "filed" | "pay">, today: string): boolean => r.status === "confirmed" && !r.filed && r.pay < today;

interface Filter {
  status: string;
  freq: string;
  kind: "" | "regular" | "extra";
  year: string;
  from: string;
  to: string;
}
const NO_FILTER: Filter = { status: "", freq: "", kind: "", year: "", from: "", to: "" };
const STATUSES = ["Draft", "Not reported", "Reporting overdue", "Ready to lodge", "Reported"];

/** A pay run's status, as a pill: its look and its words. */
export function runPill(r: Pick<RunRow, "status" | "filed" | "pay" | "ready">, today: string): readonly [string, string] {
  if (r.status === "draft") return ["draft", "Draft"];
  if (r.filed) return ["ok", "Reported"];
  if (isLate(r, today)) return ["bad", "Reporting overdue"];
  return r.ready ? ["due", "Ready to lodge"] : ["wait", "Not reported"];
}

/**
 * All pay runs (/o/[id]/pay-runs/all; 2026-12-11, from Xero's Pay employees): every pay run the business has had,
 * with its drafts. Each opens its own page. View-only people can
 * open them and change nothing.
 */
export function RunsList({ companyId, rows, today, canEdit, run, file }: {
  companyId: string;
  rows: readonly RunRow[];
  today: string;
  canEdit: boolean;
  /** The actions (props so a preview page can pass its own without the sign-in). */
  run?: (op: string, data: unknown) => Promise<FormState>;
  file?: (op: string, data: unknown) => Promise<FormState>;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("all");
  const [filter, setFilter] = useState<Filter>(NO_FILTER);
  /** What is chosen in the filter panel while it is open; null when it is shut. */
  const [choosing, setChoosing] = useState<Filter | null>(null);
  const [oldest, setOldest] = useState(false);
  const [at, setAt] = useState(1);
  const [per, setPer] = useState<PageSize>(PAGE_SIZES[0]);
  const [discarding, setDiscarding] = useState<RunRow | null>(null);
  const [filing, setFiling] = useState<RunRow | null>(null);
  const [report, setReport] = useState<RunRow | null>(null);
  const { say, node: toast } = useToast();
  const send = file ?? ((name: string, data: unknown) => stpAction(companyId, name, data));
  const op = useOp(run ?? ((name, data) => payRunAction(companyId, name, data)), say);
  const stp = useOp(send, say);
  const screen = `/o/${companyId}/pay-runs`;

  const is: Record<Tab, (r: RunRow) => boolean> = { all: () => true, draft: (r) => r.status === "draft", unfiled: (r) => r.status === "confirmed" && !r.filed, late: (r) => isLate(r, today) };
  const freqs = [...new Set(rows.map((r) => r.freq))].sort();
  const years = [...new Set(rows.flatMap((r) => (r.pay ? [taxYearOf(r.pay)] : [])))].sort().reverse();
  const found = rows.filter(
    (r) =>
      is[tab](r) &&
      (!filter.status || runPill(r, today)[1] === filter.status) &&
      (!filter.freq || r.freq === filter.freq) &&
      (!filter.kind || r.extra === (filter.kind === "extra")) &&
      (!filter.year || (!!r.pay && taxYearOf(r.pay) === filter.year)) &&
      (!filter.from || r.pay >= filter.from) &&
      (!filter.to || (!!r.pay && r.pay <= filter.to)),
  );
  // the newest pay day first, with drafts on top, until Payment date is pressed
  const list = oldest ? [...found].sort((a, b) => a.pay.localeCompare(b.pay)) : found;
  const filters = Object.values(filter).filter(Boolean).length;
  const put = (part: Partial<Filter>) => setChoosing({ ...(choosing ?? filter), ...part });
  const cut = cutPage(list.length, at, per);
  const href = (r: RunRow) => (r.status === "draft" ? screen : `${screen}/${encodeURIComponent(r.id)}`);
  const open = (r: RunRow) => {
    if (r.parked && canEdit) return op.send("open", { cal: r.parked }, () => router.push(screen));
    router.push(href(r));
  };
  const menu = (r: RunRow): (readonly [string, () => void])[] => {
    if (r.status === "draft") return canEdit ? [["Continue", () => open(r)], ...(r.parked ? ([["Discard draft", () => setDiscarding(r)]] as const) : [])] : r.open ? [["View", () => open(r)]] : [];
    return [
      ["View", () => open(r)],
      ["ATO report", () => setReport(r)],
      ...(canEdit ? ([r.filed ? (["Mark as not reported", () => stp.send("unfile", { run: r.id })] as const) : (["Mark as reported", () => setFiling(r)] as const)] as const) : []),
    ];
  };

  return (
    <div className="emps lt">
      <section className="emp-panel" aria-labelledby="pr-title" aria-busy={op.busy || stp.busy}>
        <div className="emp-bar">
          <h2 id="pr-title">Pay employees</h2>
          <span className="grow" />
          {canEdit && (
            <MenuButton
              label="New pay run"
              icon="plus"
              className="bbtn primary lt-new"
              items={[
                { text: "Regular pay run", line: "Run your next regular pay run", go: () => router.push(`${screen}?new=1`) },
                { text: "Unscheduled pay run", line: "A one-off payment, or pay that was missed", go: () => router.push(`${screen}?new=extra`) },
              ]}
            />
          )}
        </div>
        <div className="lt-tools">
          <div className="lv-chips" role="group" aria-label="Status">
            {TABS.map(([k, label]) => (
              <button key={k} type="button" aria-pressed={tab === k} onClick={() => (setTab(k), setAt(1))}>
                {label}
                <span className="num">{rows.filter(is[k]).length}</span>
              </button>
            ))}
          </div>
          <div className="lt-filters">
            {filters > 0 && (
              <button type="button" className="lt-clear" onClick={() => (setFilter(NO_FILTER), setChoosing(null), setAt(1))}>
                Clear filters
              </button>
            )}
            <button type="button" className="bbtn" aria-expanded={!!choosing} onClick={() => setChoosing(choosing ? null : filter)}>
              <Duo name="funnel" size={16} line />
              Filter
              {filters > 0 && <span className="num prx-count">{filters}</span>}
            </button>
          </div>
        </div>
        {choosing && (
          <form
            className="prx-filter"
            aria-label="Filter pay runs"
            onSubmit={(ev) => {
              ev.preventDefault();
              setFilter(choosing);
              setChoosing(null);
              setAt(1);
            }}
          >
            <div>
              <Pick label="Status" value={choosing.status} onChange={(status) => put({ status })} none="Any status" options={STATUSES.map((x) => [x, x] as const)} />
              <Pick label="Pay frequency" value={choosing.freq} onChange={(freq) => put({ freq })} none="Any frequency" options={freqs.map((x) => [x, x] as const)} />
              <Pick label="Type of pay run" value={choosing.kind} onChange={(kind) => put({ kind: kind as Filter["kind"] })} none="Any type" options={[["regular", "Regular"], ["extra", "Unscheduled"]]} />
              <Pick label="Tax year" value={choosing.year} onChange={(year) => put({ year })} none="Any tax year" options={years.map((y) => [y, taxYearLabel(y)] as const)} />
              <Day label="Paid from" value={choosing.from} onChange={(from) => put({ from })} today={today} max={choosing.to || undefined} />
              <Day label="Paid to" value={choosing.to} onChange={(to) => put({ to })} today={today} min={choosing.from || undefined} />
            </div>
            <footer>
              <button type="button" className="lt-clear" onClick={() => setChoosing(NO_FILTER)}>
                Reset filters
              </button>
              <span className="grow" />
              <button type="button" className="bbtn" onClick={() => setChoosing(null)}>
                Cancel
              </button>
              <button type="submit" className="bbtn primary">
                Apply
              </button>
            </footer>
          </form>
        )}
        {!discarding && !filing && !report && (op.error || stp.error) && (
          <div className="pr-problem">
            <Problem error={op.error ?? stp.error} />
          </div>
        )}
        {list.length ? (
          <div className="et-scroll pr-scroll">
            <table className="et-table et-click pr-table">
              <thead>
                <tr>
                  <th scope="col">Frequency</th>
                  <th scope="col">Period</th>
                  <th scope="col" aria-sort={oldest ? "ascending" : "descending"}>
                    <button type="button" onClick={() => (setOldest(!oldest), setAt(1))}>
                      Payment date
                      <span className="prx-arrow" aria-hidden="true">
                        {oldest ? "↑" : "↓"}
                      </span>
                    </button>
                  </th>
                  <th scope="col" className="r">
                    Wages
                  </th>
                  <th scope="col" className="r">
                    Tax
                  </th>
                  <th scope="col" className="r">
                    Super
                  </th>
                  <th scope="col" className="r">
                    Net pay
                  </th>
                  <th scope="col">Status</th>
                  <th scope="col" className="c-do">
                    <span className="sr">More</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {list.slice(cut.from, cut.to).map((r) => {
                  const opens = r.status === "confirmed" || r.open || canEdit;
                  return (
                    <tr key={r.parked || r.id || "open"} onClick={(ev) => opens && !(ev.target as HTMLElement).closest("button, a") && open(r)}>
                      <td>
                        <button type="button" className="et-open prx-freq" aria-label={`Open the ${r.freq.toLowerCase()} pay run ${r.end ? leaveDates(r.start, r.end) : ""}`} disabled={!opens || op.busy} onClick={() => open(r)}>
                          {r.freq}
                        </button>
                        {r.extra && <small>Unscheduled</small>}
                      </td>
                      <td>
                        <span className="pr-freq">
                          {r.end ? periodName(r.every, r.end) : "No dates yet"}
                          {r.latest && <span className="emp-pill lv-pill due">Latest</span>}
                        </span>
                      </td>
                      <td>{r.pay ? dayMonthYear(r.pay) : "–"}</td>
                      <td className="r num">{money(r.wages)}</td>
                      <td className="r num">{money(r.tax)}</td>
                      <td className="r num">{money(r.sup)}</td>
                      <td className="r num">
                        <b>{money(r.net)}</b>
                      </td>
                      <td>
                        <span className={`emp-pill lv-pill ${runPill(r, today)[0]}`}>{runPill(r, today)[1]}</span>
                      </td>
                      <td className="c-do">
                        <RowMenu label={`More for the ${r.freq.toLowerCase()} pay run ${r.start ? leaveDates(r.start, r.end) : ""}`} items={menu(r)} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="lt-body none">
            <Empty
              icon={<Duo name="note" size={26} line />}
              title={rows.length ? "No pay runs here" : "No pay runs yet"}
              text={filters ? "No pay run matches the filters." : rows.length ? "Pay runs appear here when they reach this stage." : "Generate the first one to pay your employees."}
            >
              {!rows.length && canEdit && (
                <Link href={`${screen}?new=1`} className="bbtn primary">
                  New pay run
                </Link>
              )}
            </Empty>
          </div>
        )}
        {list.length > 0 ? (
          <Pager total={list.length} cut={cut} per={per} nouns={["pay run", "pay runs"]} onPage={setAt} onPer={(n) => (setPer(n), setAt(1))} />
        ) : (
          <p className="emp-foot">Showing 0 pay runs.</p>
        )}
      </section>
      {discarding && (
        <Ask
          title="Discard this draft?"
          text={`The ${discarding.freq.toLowerCase()} pay run for ${leaveDates(discarding.start, discarding.end)} goes. The employees and the hours typed for them stay on file.`}
          yes={op.busy ? "Discarding…" : "Discard"}
          busy={op.busy}
          error={op.error}
          onYes={() => op.send("discard", { cal: discarding.parked }, () => setDiscarding(null))}
          onClose={() => (op.clear(), setDiscarding(null))}
        />
      )}
      {filing && <FileDialog runs={[filing]} run={send} say={say} onClose={() => setFiling(null)} />}
      {report && <ReportDialog companyId={companyId} pay={report} canEdit={canEdit} run={send} say={say} onClose={() => setReport(null)} />}
      {toast}
    </div>
  );
}
