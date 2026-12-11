"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { AU_STATES, hours as showHours, initials, leaveBalance, leaveLabel, leaveStage, sheetDates, sheetStageLabel, weekdayDayMonth, type LeaveRequest, type PortalApproval, type PortalPage, type SheetRow } from "@server/payroll";
import { activateStaffAction, signInStaffAction, signOutStaffAction, staffAction } from "@/app/staff-actions";
import { Ask, CardHead, Dialog, Empty, Figures, Locked, Note, Pick, Problem, SaveBar, SaveNote, Section, Text, useForm, useOp, type RunOp } from "@/components/employees/tabs/kit";
import { PayslipsTab } from "@/components/employees/tabs/PayslipsTab";
import { Tile } from "@/components/employees/PersonalFields";
import { Face, LeaveRow, lookOf, RequestDialog, tenth, ViewRequest } from "@/components/leave/leave-kit";
import { Gate } from "@/components/onboard/SelfOnboardPage";
import type { Employer } from "@/components/payslip/Slip";
import { SheetPage } from "@/components/timesheets/SheetPage";
import { SHEET_PILL } from "@/components/timesheets/SheetsPage";
import { Duo } from "@/components/ui/duo-icons";
import { useToast } from "@/lib/use-toast";

export interface StaffLink {
  org: string;
  employee: string;
  secret: string;
}
export type StaffTab = "payslips" | "leave" | "timesheets" | "details" | "approve";

/** Their link, before they are signed in on this browser: choose a password, or enter it. Nothing about them is on it but the business's name. */
export function StaffGate({ link, business, first }: { link: StaffLink; business: string; /** The first visit. */ first: boolean }) {
  const router = useRouter();
  return (
    <Gate
      mode={first ? "activate" : "signin"}
      link={{ ...link }}
      business={business}
      words={{ title: first ? "Choose a password" : "Welcome back", lead: first ? `Your pay, leave and timesheets at ${business} are behind it. Use at least 8 characters, with a number.` : `Enter your password to see your pay, leave and timesheets at ${business}.`, button: first ? "Open my page" : "Log in", foot: `Forgot your password? Ask ${business} for a new link.` }}
      act={first ? activateStaffAction : signInStaffAction}
      onOpen={() => router.refresh()}
    />
  );
}

/**
 * The staff portal (/staff/…; 2026-12-11, from Xero Me, in Payroll's look): an employee's payslips, leave,
 * timesheets and contact details, and, for someone who can approve, what waits for them. No side bar and no business
 * chooser: they sign in with their own link, not with Accountant Genie. The tab and the open timesheet are in the
 * address.
 */
export function StaffPage({ link, page, employer, today, tab, run }: { link: StaffLink; page: PortalPage; employer: Employer; today: string; tab: StaffTab; run?: (op: string, data: unknown) => ReturnType<typeof staffAction> }) {
  const router = useRouter();
  const { say, node: toast } = useToast();
  const [leaving, go] = useTransition();
  const [dirty, setDirty] = useState(false);
  const [asking, setAsking] = useState<StaffTab | null>(null);
  const base = `/staff/${encodeURIComponent(link.org)}/${encodeURIComponent(link.employee)}/${encodeURIComponent(link.secret)}`;
  const send = run ?? ((op: string, data: unknown) => staffAction(link, op, data));
  const tabs: readonly (readonly [StaffTab, string])[] = [["payslips", "Payslips"], ["leave", "Leave"], ["timesheets", "Timesheets"], ["details", "My details"], ...(page.approver ? ([["approve", "To approve"]] as const) : [])];
  const open = (t: StaffTab) => {
    setDirty(false);
    setAsking(null);
    router.push(`${base}?tab=${t}`);
  };
  const parts = { page, today, send, say };

  return (
    <div className="ob st">
      <header className="ob-top">
        {/* eslint-disable-next-line @next/next/no-img-element -- static brand file, already the right size */}
        <img className="ob-logo" src="/images/logo-full.png" alt="Accountant Genie" width={84} height={32} />
        <p className="ob-what">
          <b>{page.name}</b>
          <span>{[page.title, employer.name].filter(Boolean).join(", ")}</span>
        </p>
        <button type="button" className="bbtn" disabled={leaving} onClick={() => go(async () => (await signOutStaffAction(), router.refresh()))}>
          Sign out
        </button>
        <span className="ob-me st-me" aria-hidden="true">
          {initials(page.name)}
        </span>
      </header>
      <nav className="st-tabs" aria-label="Your pages">
        <div>
          {tabs.map(([k, label]) => (
            <button key={k} type="button" aria-current={tab === k ? "page" : undefined} onClick={() => (tab === k && !page.sheet ? undefined : dirty ? setAsking(k) : open(k))}>
              {label}
              {k === "approve" && page.approvals.length > 0 && <span className="num">{page.approvals.length}</span>}
            </button>
          ))}
        </div>
      </nav>
      <main className="ob-main st-main edt empx">
        <h1 className="sr">{tabs.find(([k]) => k === tab)?.[1]}</h1>
        {page.shut && (
          <Note>
            You&apos;re not in {employer.name}&apos;s pay runs at the moment. You can still see your payslips here, but not send anything in.
          </Note>
        )}
        {tab === "payslips" && <PayslipsTab file={{ entry: { name: page.name, nextPay: "" }, ytd: { from: page.from }, bank: page.banks[0] ?? null, tabs: { slips: page.slips } }} today={today} employer={employer} />}
        {tab === "leave" && <Leave {...parts} />}
        {tab === "timesheets" && (page.sheet ? <SheetPage key={page.sheet.id} companyId={link.org} file={page.sheet} today={today} canEdit={!page.shut} run={send} self={`${base}?tab=timesheets`} onDirty={setDirty} /> : <Sheets {...parts} base={base} />)}
        {tab === "details" && <Details {...parts} business={employer.name} onDirty={setDirty} />}
        {tab === "approve" && page.approver && <Approve {...parts} />}
      </main>
      {asking && <Ask title="Leave without saving?" text="What you changed isn't saved yet." yes="Leave" onYes={() => open(asking)} onClose={() => setAsking(null)} />}
      {toast}
    </div>
  );
}

interface PartProps {
  page: PortalPage;
  today: string;
  send: RunOp;
  say: (msg: string) => void;
}

const STAGE: Record<string, string> = { review: "Waiting for approval", upcoming: "Approved", unpaid: "Approved", taken: "Taken", rejected: "Declined" };

function Leave({ page, today, send, say }: PartProps) {
  const { leave, pay, slips } = page.leave;
  const op = useOp(send, say);
  const [request, setRequest] = useState<LeaveRequest | "new" | null>(null);
  const [viewing, setViewing] = useState<LeaveRequest | null>(null);
  const [cancelling, setCancelling] = useState<LeaveRequest | null>(null);
  const rows = [...leave.requests].sort((a, b) => b.start.localeCompare(a.start)).map((r) => ({ r, stage: leaveStage(r, today, slips) }));
  return (
    <>
      <div className="edt-card">
        <CardHead title="Leave balances" icon="sun" tone="amber" />
        <div className="lv-top">
          {leave.types.length ? (
            <div className="lv-bals">
              {leave.types.map((t) => {
                const n = leaveBalance(leave.types, leave.requests, t.key, today, pay, "", slips) ?? 0;
                const [icon, tone] = lookOf(t.key);
                return (
                  <div key={t.key} className={`lv-bal st-bal${n < 0 ? " neg" : ""}`}>
                    <Tile icon={icon} tone={tone} />
                    <span className="lv-bal-t">
                      <span className="lv-bal-n">{leaveLabel(t)}</span>
                      <b className="num">
                        {showHours(n)} <em>hours</em>
                      </b>
                      <span className="lv-bal-d">About {tenth(n / page.day)} days</span>
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="lv-none">Your employer hasn&apos;t set up any leave balances for you yet.</p>
          )}
        </div>
      </div>
      <div className="edt-card" aria-busy={op.busy}>
        <div className="edt-card-h edt-head">
          <h3 className="edt-h4">
            <Tile icon="cal" tone="green" />
            Your leave
          </h3>
          {!page.shut && (
            <button type="button" className="bbtn primary lv-new" onClick={() => setRequest("new")}>
              <Duo name="plus" size={16} stroke={2.2} />
              Request leave
            </button>
          )}
        </div>
        {rows.length ? (
          <div className="lv-body">
            <section className="lv-group">
              <ul>
                {rows.map(({ r, stage }) => (
                  <LeaveRow
                    key={r.id}
                    r={r}
                    stage={stage}
                    stageLabel={STAGE[stage]}
                    today={today}
                    paid={0}
                    inRun={0}
                    due=""
                    canEdit={!page.shut}
                    self
                    busy={op.busy}
                    onOpen={() => (stage === "review" && !page.shut ? setRequest(r) : setViewing(r))}
                    onApprove={() => {}}
                    onReject={() => setCancelling(r)}
                    onLate={() => {}}
                  />
                ))}
              </ul>
            </section>
          </div>
        ) : (
          <Empty icon={<Duo name="sun" size={26} line />} title="No leave yet" text="Leave you ask for is listed here." />
        )}
      </div>
      {request && <RequestDialog kind="leave" old={request === "new" ? undefined : request} person={page.leave} run={(_who, name, data) => send(name, data)} say={say} today={today} self onClose={() => setRequest(null)} />}
      {viewing && <ViewRequest r={viewing} stage={leaveStage(viewing, today, slips)} person={page.leave} onClose={() => setViewing(null)} />}
      {cancelling && (
        <Ask
          title="Cancel this request?"
          text={`${leaveLabel(cancelling)}, ${showHours(cancelling.total)} hours. Nobody has answered it yet.`}
          yes={op.busy ? "Cancelling…" : "Cancel request"}
          busy={op.busy}
          error={op.error}
          onYes={() => op.send("leave-cancel", { id: cancelling.id }, () => setCancelling(null))}
          onClose={() => (op.clear(), setCancelling(null))}
        />
      )}
    </>
  );
}

function Sheets({ page, send, say, base }: PartProps & { base: string }) {
  const router = useRouter();
  const [making, setMaking] = useState(false);
  const [start, setStart] = useState(page.sheetPerson.period);
  const op = useOp(async (name, data) => {
    const answer = (await send(name, data)) as Awaited<ReturnType<typeof staffAction>>;
    if (answer.id) router.push(`${base}?tab=timesheets&sheet=${answer.id}`);
    return answer;
  }, say);
  const rows = [...page.sheets].sort((a, b) => b.start.localeCompare(a.start));
  const open = (r: SheetRow) => router.push(`${base}?tab=timesheets&sheet=${r.id}`);
  return (
    <div className="edt-card">
      <div className="edt-card-h edt-head">
        <h3 className="edt-h4">
          <Tile icon="clock" tone="blue" />
          Your timesheets
        </h3>
        {!page.shut && (
          <button type="button" className="bbtn primary lv-new" onClick={() => (op.clear(), setMaking(true))}>
            <Duo name="plus" size={16} stroke={2.2} />
            New timesheet
          </button>
        )}
      </div>
      {rows.length ? (
        <div className="et-scroll">
          <table className="et-table et-click et-slips">
            <thead>
              <tr>
                <th scope="col">Pay period</th>
                <th scope="col" className="r">
                  Hours
                </th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} onClick={(ev) => !(ev.target as HTMLElement).closest("button") && open(r)}>
                  <td>
                    <button type="button" className="et-open" onClick={() => open(r)}>
                      {sheetDates(r.start, r.end)}
                    </button>
                  </td>
                  <td className="r num">{showHours(r.hours)}</td>
                  <td>
                    <span className={`emp-pill lv-pill ${SHEET_PILL[r.stage]}`}>{r.stage === "processed" ? "Paid" : r.stage === "pending" ? "Waiting for approval" : sheetStageLabel(r.stage)}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty icon={<Duo name="clock" size={26} line />} title="No timesheets yet" text="Make one for a pay period, enter your hours and send it for approval." />
      )}
      {making && (
        <Dialog
          title="New timesheet"
          busy={op.busy}
          onClose={() => setMaking(false)}
          foot={
            <>
              <button type="button" className="bbtn" disabled={op.busy} onClick={() => setMaking(false)}>
                Cancel
              </button>
              <button type="button" className="bbtn primary" disabled={op.busy} onClick={() => op.send("create", { start })}>
                {op.busy ? "Making…" : "Create timesheet"}
              </button>
            </>
          }
        >
          <div className="et-form" ref={op.root}>
            <Problem error={op.error} />
            <Pick label="Pay period" value={start} onChange={setStart} options={page.sheetPerson.periods.map((p) => [p.start, sheetDates(p.start, p.end)] as const)} />
          </div>
        </Dialog>
      )}
    </div>
  );
}

const STATES = AU_STATES.map((s) => [s, s] as const);

function Details({ page, send, say, business, onDirty }: PartProps & { business: string; onDirty: (on: boolean) => void }) {
  const form = useForm(page.form, onDirty);
  const op = useOp(send, say);
  const v = form.value;
  const box = (k: string, label: string, more: { optional?: boolean; type?: string; hint?: string } = {}) => <Text key={k} label={label} value={v[k] ?? ""} onChange={(x) => form.set({ [k]: x })} error={op.errors[k]} maxLength={120} {...more} />;
  return (
    <>
      <div className="edt-card" ref={op.root} aria-busy={op.busy}>
        <CardHead title="Your details" dirty={form.dirty} />
        <Problem error={op.error} />
        <Section icon="phone" tone="sky" title="Contact details" lead={`${business} uses these to reach you.`}>
          {box("addr1", "Address")}
          {box("addr2", "Address line 2", { optional: true })}
          {box("suburb", "Suburb")}
          <Pick label="State" none="Choose a state" options={STATES} value={v.state ?? ""} onChange={(state) => form.set({ state })} error={op.errors.state} />
          {box("postcode", "Postcode")}
          {box("mobile", "Mobile number", { type: "tel" })}
          {box("phone", "Phone number", { optional: true, type: "tel" })}
        </Section>
        <Section icon="heart" tone="pink" title="Emergency contact" lead="Who to call if something happens at work.">
          {box("ename", "Name", { optional: true })}
          {box("erel", "Relationship", { optional: true })}
          {box("ephone", "Phone number", { optional: true, type: "tel" })}
          {box("eemail", "Email", { optional: true, type: "email" })}
        </Section>
        <Section icon="bank" tone="green" title="Pay and super" lead={`To keep your pay safe, only ${business} can change these.`}>
          {page.banks.length ? page.banks.map((b) => <Locked key={b.id} label={page.banks.length > 1 ? `Bank account, ${b.name || "unnamed"}` : "Bank account"} value={`${b.bsb} ${b.account}`.trim()} hint={b.amount ? `$${b.amount.toFixed(2)} each pay` : undefined} />) : <Locked label="Bank account" value="Not on file" />}
          {page.supers.length ? page.supers.map((s) => <Locked key={s.name + s.member} label="Super fund" value={s.name} hint={s.member ? `Member ${s.member}` : undefined} />) : <Locked label="Super fund" value="Not on file" />}
        </Section>
      </div>
      <SaveBar busy={op.busy} dirty={form.dirty} onCancel={() => (op.clear(), form.reset())} onSave={() => op.send("details", v)} left={<SaveNote errors={op.errors} dirty={form.dirty} rest="Your details are up to date" />} />
    </>
  );
}

function Approve({ page, send, say }: PartProps) {
  const op = useOp(send, say);
  const [open, setOpen] = useState<PortalApproval | null>(null);
  const [declining, setDeclining] = useState<PortalApproval | null>(null);
  const answer = (a: PortalApproval, yes: boolean) => op.send(yes ? "approve" : "decline", { kind: a.kind, id: a.id, emp: a.emp }, () => (setOpen(null), setDeclining(null)));
  return (
    <div className="edt-card" aria-busy={op.busy}>
      <CardHead title="To approve" icon="check" tone="green" end={page.approvals.length ? (page.approvals.length === 1 ? "1 waiting" : `${page.approvals.length} waiting`) : undefined} />
      {!open && !declining && <Problem error={op.error} />}
      {page.approvals.length ? (
        <ul className="st-list">
          {page.approvals.map((a) => (
            <li key={a.id}>
              <Face name={a.name} photo={a.photo} />
              <span className="ps-t">
                <b>{a.name}</b>
                <small>
                  {a.what}, {a.dates}
                  {a.note && `. ${a.note}`}
                </small>
              </span>
              <b className="num st-h">{showHours(a.hours)} h</b>
              <span className="st-do">
                {a.kind === "times" && (
                  <button type="button" className="bbtn" onClick={() => setOpen(a)}>
                    See hours
                  </button>
                )}
                <button type="button" className="bbtn" disabled={op.busy} onClick={() => setDeclining(a)}>
                  Decline
                </button>
                <button type="button" className="bbtn primary" disabled={op.busy} onClick={() => answer(a, true)}>
                  Approve
                </button>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <Empty icon={<Duo name="check" size={26} line />} title="Nothing to approve" text="Leave and timesheets your team sends in appear here." />
      )}
      {open && (
        <Dialog
          title={`${open.name}'s timesheet`}
          busy={op.busy}
          onClose={() => setOpen(null)}
          foot={
            <>
              <button type="button" className="bbtn" disabled={op.busy} onClick={() => (setDeclining(open), setOpen(null))}>
                Decline
              </button>
              <button type="button" className="bbtn primary" disabled={op.busy} onClick={() => answer(open, true)}>
                {op.busy ? "Approving…" : "Approve"}
              </button>
            </>
          }
        >
          <div className="et-form">
            <Problem error={op.error} />
            <Figures plain items={[["Total hours", showHours(open.hours)], ["Days worked", String(open.days.filter((d) => d.hours > 0).length)], ["Pay period", open.dates]]} />
            <div className="et-periods">
              {open.days.map((d) => (
                <div key={d.date} className="et-line">
                  <span>{weekdayDayMonth(d.date)}</span>
                  <span className="num">{d.hours ? showHours(d.hours) : "–"}</span>
                </div>
              ))}
            </div>
          </div>
        </Dialog>
      )}
      {declining && (
        <Ask
          title={declining.kind === "leave" ? "Decline this leave?" : "Decline this timesheet?"}
          text={`${declining.name}: ${declining.what.toLowerCase()}, ${declining.dates}, ${showHours(declining.hours)} hours.`}
          yes={op.busy ? "Declining…" : "Decline"}
          busy={op.busy}
          error={op.error}
          onYes={() => answer(declining, false)}
          onClose={() => (op.clear(), setDeclining(null))}
        />
      )}
    </div>
  );
}
