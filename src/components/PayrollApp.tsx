"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { issuesFor, listEmployees, periodEnd, periodName, type AppState, type PayPerson, type RunEvent } from "@server/payroll";
import { PayrollProvider, scrollToTop, usePayroll } from "@/state/PayrollProvider";
import { openEmployee, selectedEmployee } from "@/state/transitions";
import { Empty } from "./employees/tabs/kit";
import { SidePanel } from "./panel/SidePanel";
import { DraftRun } from "./runs/DraftRun";
import { GenerateModal } from "./runs/GenerateModal";
import { isoDay } from "./runs/parts";
import { PaySlipEditor } from "./runs/PaySlipEditor";
import { PageHeader } from "./shell/PageHeader";
import { useShellAlerts } from "./shell/ShellFrame";
import { Duo } from "./ui/duo-icons";
import { Wizard } from "./wizard/Wizard";
import { WizardFooter } from "./wizard/WizardFooter";

export interface PayrollAppProps {
  initialState: AppState;
  /** The business (Accountant Genie client id); every save goes to it. */
  companyId: string;
  readOnly?: boolean;
  /** Opens the Generate pop-up at once, with the kind of pay run chosen. */
  generate?: "" | "regular" | "extra";
  /** From people's own files, by employee id (`payPeopleOf`). */
  people: Record<string, PayPerson>;
  /** The open run's history. */
  log: RunEvent[];
}

/** The open pay run of one business: the draft, its payslips, and the step-by-step view (the Classic artifact's). */
export function PayrollApp({ initialState, companyId, readOnly = false, generate = "", people, log }: PayrollAppProps) {
  return (
    <PayrollProvider initialState={initialState} companyId={companyId} readOnly={readOnly} generate={!!generate}>
      <Shell people={people} log={log} extra={generate === "extra"} />
    </PayrollProvider>
  );
}

const employeeIn = () => new URLSearchParams(window.location.search).get("employee") ?? "";

function Shell({ people, log, extra }: { people: Record<string, PayPerson>; log: RunEvent[]; extra: boolean }) {
  const { state, live, update, calc, companyId, readOnly, genOpen, setGenOpen, flush } = usePayroll();
  const router = useRouter();
  const asked = useSearchParams().get("employee") ?? "";
  const base = `/o/${companyId}/pay-runs`;
  const [steps, setSteps] = useState(false);
  const run = state.run;
  const inSlip = state.view === "wizard" && !!run?.ids.length;
  const slip = inSlip ? selectedEmployee(state).id : "";
  useShellAlerts(listEmployees(state).filter((e) => issuesFor(e, calc(e.id)).length).length);

  const open = (id: string) => {
    setSteps(false);
    update((d) => openEmployee(d, id));
    scrollToTop();
  };
  const close = () => {
    setSteps(false);
    update((d) => void (d.view = "runs"));
    scrollToTop();
  };

  // the address has whose payslip is open, so Back goes to the one before and a refresh stays on it
  useEffect(() => {
    if (slip !== employeeIn()) window.history.pushState(null, "", slip ? `${base}?employee=${encodeURIComponent(slip)}` : base);
  }, [slip, base]);
  const latest = useRef({ slip, open, close });
  useEffect(() => {
    latest.current = { slip, open, close };
  });
  useEffect(() => {
    const now = latest.current;
    if (asked !== employeeIn() || asked === now.slip) return;
    if (asked) now.open(asked);
    else now.close();
  }, [asked]);

  // Generate: the draft it made is under it; with none, back to the list of pay runs
  const wasOpen = useRef(genOpen);
  const draft = !!run && run.status !== "gross";
  useEffect(() => {
    if (wasOpen.current && !genOpen) {
      if (draft) window.history.replaceState(null, "", base);
      else router.push(`${base}/all`);
    }
    wasOpen.current = genOpen;
  }, [genOpen, draft, base, router]);

  // once the run is confirmed it has a page of its own; once it is deleted there is nothing to show here
  const was = useRef(live.run?.status);
  const status = live.run?.status;
  const runId = live.run?.id ?? `${live.settings.start}|${live.settings.pay}`;
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    const before = was.current;
    was.current = status;
    if (readOnly || before !== "draft" || status === "draft") return;
    setLeaving(true);
    const to = status === "gross" ? `${base}/${encodeURIComponent(runId)}` : `${base}/all`;
    void (async () => {
      for (let i = 0; i < 8; i++)
        if (await flush()) {
          router.replace(to);
          return;
        }
      setLeaving(false);
    })();
  }, [status, runId, readOnly, base, flush, router]);

  const period = periodName(state.settings.freq, isoDay(periodEnd(state.settings)));

  if (inSlip && steps)
    return (
      <div className="dockwrap">
        <div className="dockmain">
          <PageHeader steps onBack={() => setSteps(false)} />
          <div className="container px flush">
            <div className="pagecol">
              <Wizard />
            </div>
          </div>
          <footer className="px">
            Rates follow the General Retail Industry Award 2020: span cl. 15.1, part-time overtime cl. 10.8. Casual overtime rates are defaults to check against
            Table 11. Names, IDs and TFNs are fictional; 123 456 782 is a common test TFN. PAYG tax uses the ATO Schedule 1 statement of formulas (y = a × x − b) for
            the pay date: from 1 July 2026, legislative instrument F2026L00716; 1 July 2024 – 30 June 2026, NAT 1004.
          </footer>
          <WizardFooter onBack={() => setSteps(false)} />
        </div>
        <SidePanel />
      </div>
    );

  return (
    <>
      <PageHeader plain={inSlip} />
      <main className="container px flush" aria-busy={leaving}>
        {inSlip ? (
          <PaySlipEditor key={slip} e={selectedEmployee(state)} person={people[slip]} period={period} open={open} close={close} steps={() => (setSteps(true), scrollToTop())} />
        ) : draft || (run && leaving) ? (
          <DraftRun people={people} log={log} period={period} open={open} />
        ) : (
          <div className="emps lt">
            <section className="emp-panel" aria-label="Pay employees">
              <div className="emp-bar">
                <h2>Pay employees</h2>
              </div>
              <div className="lt-body none">
                {!leaving && (
                  <Empty icon={<Duo name="note" size={26} line />} title="New pay run" text="Choose the pay period and who to pay.">
                    {!readOnly && (
                      <button type="button" id="openGen" className="bbtn primary" onClick={() => setGenOpen(true)}>
                        New pay run
                      </button>
                    )}
                  </Empty>
                )}
              </div>
            </section>
          </div>
        )}
      </main>
      {genOpen && !readOnly && <GenerateModal extra={extra} />}
    </>
  );
}
