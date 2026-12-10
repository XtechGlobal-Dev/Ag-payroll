"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { startTransition, useActionState, useEffect, useId, useRef, useState, useTransition, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { dayMonthYear, initials, money, PHOTO_MAX_CHARS, TODO_FIELD, TODO_LABEL, todoNote, type EmployeeFile, type PayCycle } from "@server/payroll";
import { deleteEmployeeAction, setEmployeeActiveAction, setPhotoAction, updatePersonalAction } from "@/app/employee-actions";
import { EditEmployeeDialog } from "@/components/employees/AddEmployeeDialog";
import { BankTab } from "@/components/employees/BankTab";
import { TodoPill } from "@/components/employees/EmployeesPage";
import { useMenu } from "@/components/employees/NewEmployeeButton";
import { ARROW_LEFT, CHEVRON, PersonalFields, Svg, UPLOAD } from "@/components/employees/PersonalFields";
import { Duo, type DuoName } from "@/components/ui/duo-icons";
import { EMPTY_FORM, type FormState } from "@/lib/form-state";

type Tab = "details" | "employment" | "taxes" | "leave" | "bank" | "payslips" | "template" | "opening" | "files" | "notes";
/** The tabs, in the design's order. The address keeps the open one (`?tab`); Details is the page without it. */
const TABS: readonly [Tab, string][] = [
  ["details", "Details"],
  ["employment", "Employment"],
  ["taxes", "Taxes"],
  ["leave", "Leave"],
  ["bank", "Bank accounts"],
  ["payslips", "Payslips"],
  ["template", "Pay template"],
  ["opening", "Opening balances"],
  ["files", "Files"],
  ["notes", "Notes"],
];
/** The page's title for each tab. */
const TITLE: Record<Tab, string> = {
  details: "Personal details",
  employment: "Employment",
  taxes: "Taxes and super",
  leave: "Leave",
  bank: "Bank accounts",
  payslips: "Payslips",
  template: "Pay template",
  opening: "Opening balances",
  files: "Files",
  notes: "Notes",
};

/** The tabs Payroll has nothing behind yet: what each says instead of pretending. */
const NOT_YET: Partial<Record<Tab, [string, string]>> = {
  leave: ["Leave isn't kept here yet", "Leave taken is entered in a pay run's hours. Balances and leave requests aren't available yet."],
  payslips: ["Payslips aren't available yet", "They arrive with Reporting."],
  template: ["Pay templates aren't available yet", "Their pay is set on the Employment tab and in each pay run."],
  opening: ["Opening balances aren't available yet", "Earnings this year count only pay runs confirmed in Payroll."],
  files: ["Files can't be stored yet", "Payroll has nowhere to keep an employee's documents yet."],
  notes: ["Notes aren't available yet", "There is nowhere to keep notes about an employee yet."],
};

/** A figure of the summary strip that stays covered until "View" is pressed. */
function Hidden({ icon, label, value }: { icon: DuoName; label: string; value: string }) {
  const [shown, setShown] = useState(false);
  return (
    <div className="edt-fig">
      <span className="edt-ic">
        <Duo name={icon} size={18} line />
      </span>
      <span className="edt-fig-text">
        <small>{label}</small>
        <b className="num">{shown ? value : "••••••"}</b>
      </span>
      <button type="button" className="edt-view" aria-pressed={shown} aria-label={`${shown ? "Hide" : "View"} ${label.toLowerCase()}`} onClick={() => setShown(!shown)}>
        {shown ? "Hide" : "View"}
      </button>
    </div>
  );
}

/** A label and its value in the Employment and Taxes lists. */
function Row({ label, children, note }: { label: string; children: ReactNode; note?: ReactNode }) {
  return (
    <div className="edt-row">
      <dt>{label}</dt>
      <dd>
        {children}
        {note && <small>{note}</small>}
      </dd>
    </div>
  );
}

const None = ({ children }: { children: ReactNode }) => <span className="emp-none">{children}</span>;

/** Their photo, or their initials on the blue circle. */
function Face({ photo, name, className }: { photo: string; name: string; className: string }) {
  return photo ? (
    // eslint-disable-next-line @next/next/no-img-element -- a small data URL from the pay run document, not a file to optimise
    <img className={`emp-av ${className}`} src={photo} alt="" />
  ) : (
    <span className={`emp-av blue ${className}`} aria-hidden="true">
      {initials(name)}
    </span>
  );
}

/** Shrink a chosen picture to a 192px square JPEG data URL (cropped from its middle), small enough to keep on file. */
async function squarePhoto(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    if (!side) throw new Error("empty");
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 192;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("no canvas");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, 192, 192);
    ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, 192, 192);
    for (const q of [0.85, 0.7, 0.5]) {
      const out = canvas.toDataURL("image/jpeg", q);
      if (out.length <= PHOTO_MAX_CHARS) return out;
    }
    throw new Error("too big");
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * One employee's own page (/o/[id]/employees/[employeeId]; a click anywhere on an employee's row opens it), built
 * from the user's design image (2026-12-09): the back button with the crumbs and the tab's title, the tinted
 * summary strip (the name with a chooser for the other employees, their pay and their earnings this year behind
 * "View", the next pay day), the ten tabs, the tab's card and History. The business header above it is the shell's.
 *
 * Details is the design's Personal details card, each section's name on the left and its fields in two columns:
 * Basic information (with the photo and Upload photo), Contact information (with Address search and the staff
 * portal box) and Emergency contact, then Delete, Cancel and Save. All of it works: Save keeps the form
 * (`updatePersonalAction`), Upload photo keeps a 192px picture, Address search reads an address typed on one line
 * into the fields, Delete asks and then takes them off file, and History lists the changes made since 2026-12-09.
 * The staff portal doesn't exist, so its box only says so. Employment and Taxes show what is on file with Update
 * opening the Edit dialog; Bank accounts is the account they are paid into (`BankTab`); the other six tabs have
 * nothing behind them yet and say so. View-only people see
 * everything and can change nothing.
 */
export function EmployeeDetail({
  companyId,
  file,
  cycle,
  today,
  canEdit,
  listHref,
  payrollHref,
  save = updatePersonalAction,
  saveBank,
}: {
  /** The business (Accountant Genie client id). */
  companyId: string;
  file: EmployeeFile;
  cycle: PayCycle;
  /** yyyy-mm-dd, from the server. */
  today: string;
  canEdit: boolean;
  /** The Employees page. */
  listHref: string;
  payrollHref: string;
  /** The Personal details form's action (a prop so a preview page can pass one without the sign-in). */
  save?: (prev: FormState, formData: FormData) => Promise<FormState>;
  /** The Bank accounts tab's action (a prop for the same reason). */
  saveBank?: (prev: FormState, formData: FormData) => Promise<FormState>;
}) {
  const e = file.entry;
  const params = useSearchParams();
  const tabParam = params.get("tab");
  const tab: Tab = TABS.find(([key]) => key === tabParam)?.[0] ?? "details";
  const [sent, action, saving] = useActionState(save, EMPTY_FORM);
  const [gone, remove, removing] = useActionState(deleteEmployeeAction, EMPTY_FORM);
  const [dob, setDob] = useState(file.personal.dob);
  /** Cancel: the answer being set aside, and a fresh form (`n`) showing what is on file. */
  const [fresh, setFresh] = useState<{ dropped: FormState; n: number }>({ dropped: EMPTY_FORM, n: 0 });
  const [edit, setEdit] = useState<{ focus?: string; n: number } | null>(null);
  const [asking, setAsking] = useState(false);
  const [history, setHistory] = useState(false);
  const [toast, setToast] = useState("");
  const [busy, start] = useTransition();
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const opened = useRef(0);
  const photoInput = useRef<HTMLInputElement>(null);
  const who = useMenu();
  const ids = useId();

  // what was typed comes back after a refused Save; otherwise the form shows what is on file
  const refused = sent !== fresh.dropped && !!(sent.fieldErrors || sent.error);
  const state: FormState = refused ? { ...sent, values: sent.values ?? file.personal } : { values: file.personal };
  const cancel = () => {
    setFresh({ dropped: sent, n: fresh.n + 1 });
    setDob(file.personal.dob);
  };

  const router = useRouter();
  const say = (msg: string, ms = 3500) => {
    setToast(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), ms);
  };
  useEffect(() => () => clearTimeout(toastTimer.current), []);
  useEffect(() => {
    if (sent.notice) say(sent.notice);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a new answer from the server matters
  }, [sent]);
  // just added from the New employee page or from Review (`?added=1`): say what comes next, once, and tidy the
  // address. Only what their file really still needs is named: someone reviewed from self-onboarding has sent
  // their TFN and super fund already.
  // back from the Update page's "Save & continue" (`?updated=1`, with `run=1` when a new TFN put the open pay
  // run back to draft): the same, for what was saved.
  useEffect(() => {
    const next = new URLSearchParams(window.location.search);
    const added = next.get("added") === "1";
    if (!added && next.get("updated") !== "1") return;
    const needs = todoNote(e.todo).replace(/^Needs /, "");
    const still = needs ? ` They still need ${needs}: set ${e.todo.length > 1 ? "them" : "it"} with Update.` : "";
    if (added) say(`${e.name} is added${e.inRun ? " and joined the open pay run, which is back to draft" : ""}.${still}`);
    else say(`${e.name}'s details are saved.${next.get("run") === "1" ? " The open pay run is back in draft: check their pay there." : ""}${still}`, 6000);
    next.delete("added");
    next.delete("updated");
    next.delete("run");
    window.history.replaceState(null, "", `?${next}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the page opens
  }, []);
  // Delete's question closes on Escape
  useEffect(() => {
    if (!asking) return;
    const onKey = (ev: KeyboardEvent) => ev.key === "Escape" && !removing && setAsking(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [asking, removing]);

  const openTab = (v: Tab) => {
    const next = new URLSearchParams(window.location.search);
    if (v === "details") next.delete("tab");
    else next.set("tab", v);
    const qs = next.toString();
    window.history.replaceState(null, "", qs ? `?${qs}` : window.location.pathname);
  };
  /** The arrow keys, Home and End move along the tabs. */
  const onTabKey = (ev: React.KeyboardEvent<HTMLDivElement>) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(ev.key)) return;
    ev.preventDefault();
    const at = TABS.findIndex(([key]) => key === tab);
    const to = ev.key === "Home" ? 0 : ev.key === "End" ? TABS.length - 1 : (at + (ev.key === "ArrowRight" ? 1 : -1) + TABS.length) % TABS.length;
    openTab(TABS[to][0]);
    ev.currentTarget.querySelectorAll<HTMLElement>("[role='tab']")[to]?.focus();
  };

  /** Send one of the page's small changes (pay runs on or off, the photo) and say what the server answered. */
  const send = (run: (data: FormData) => Promise<FormState>, fields: Record<string, string>) => {
    if (busy) return;
    const data = new FormData();
    data.set("companyId", companyId);
    data.set("id", e.id);
    for (const [name, value] of Object.entries(fields)) data.set(name, value);
    start(async () => {
      try {
        const answer = await run(data);
        if (answer?.error || answer?.notice) say(answer.error ?? answer.notice ?? "");
      } catch {
        say("That wasn't saved. Check your connection and try again.");
      }
    });
  };
  const setActive = (on: boolean) => send((data) => setEmployeeActiveAction(EMPTY_FORM, data), on ? { active: "on" } : {});
  const choosePhoto = async (picked: File | undefined) => {
    if (photoInput.current) photoInput.current.value = "";
    if (!picked) return;
    let photo = "";
    try {
      photo = await squarePhoto(picked);
    } catch {
      say("That file isn't a picture Payroll can read. Choose a JPEG or PNG.");
      return;
    }
    send((data) => setPhotoAction(EMPTY_FORM, data), { photo });
  };
  const openEdit = (focus?: string) => setEdit({ focus, n: ++opened.current });
  /** The Update page (their income type, and their TFN or TFN exemption); its close button comes back here. */
  const updateHref = `${listHref}/${encodeURIComponent(e.id)}/update?from=file`;
  /** Update from the status pill and the Taxes tab: the Update page while that is what's missing, else the dialog. */
  const openUpdate = (focus?: string) => (e.stp ? router.push(updateHref) : openEdit(focus));

  const notYet = NOT_YET[tab];

  return (
    <div className="edt" aria-busy={busy || saving || removing}>
      {/* one card for the page's head: where you are, the summary and the tabs */}
      <div className="edt-hero">
        <header className="edt-top">
          <Link href={listHref} className="edt-back" aria-label="Back to employees">
            <Svg d={ARROW_LEFT} size={18} />
          </Link>
          <div className="edt-top-text">
            <nav className="edt-crumbs" aria-label="Breadcrumb">
              <Link href={listHref}>Employees</Link>
              <span aria-hidden="true">›</span>
              <b aria-current="page">{e.name}</b>
            </nav>
            <h2>{TITLE[tab]}</h2>
          </div>
          {/* the row's right side: how they are employed, and what the Employees list says under "Action required" */}
          <div className="edt-status" role="group" aria-label="Status">
            <span className="emp-pill off">{file.typeLabel}</span>
            <TodoPill active={e.active} todo={e.todo} onOpen={canEdit ? openUpdate : undefined} />
          </div>
        </header>

        <section className="edt-strip" aria-label="Summary">
          <div className="edt-who" ref={who.wrap}>
            {file.others.length ? (
              <button ref={who.button} type="button" className="edt-pick" aria-haspopup="menu" aria-expanded={who.open} onClick={() => who.setOpen(!who.open)}>
                <Face photo={e.photo} name={e.name} className="edt-av" />
                <span className="edt-pick-text">
                  <small>Employee name</small>
                  <b>{e.name}</b>
                </span>
                <Svg d={CHEVRON} size={15} stroke={2.2} />
              </button>
            ) : (
              <div className="edt-pick">
                <Face photo={e.photo} name={e.name} className="edt-av" />
                <span className="edt-pick-text">
                  <small>Employee name</small>
                  <b>{e.name}</b>
                </span>
              </div>
            )}
            {who.open && (
              <div ref={who.list} className="ov-menu emp-opts edt-others" role="menu" aria-label="Other employees">
                {file.others.map((o) => (
                  <Link key={o.id} role="menuitem" className="emp-opt" href={`${listHref}/${encodeURIComponent(o.id)}`} onClick={() => who.setOpen(false)}>
                    <b>{o.name}</b>
                    {!o.active && <small>Left out of pay runs</small>}
                  </Link>
                ))}
              </div>
            )}
          </div>
          <Hidden icon="card" label={e.basis === "salary" ? "Annual salary" : "Hourly rate"} value={money(e.rate)} />
          <Hidden icon="trend" label="Earnings YTD" value={money(file.ytd.amount)} />
          <div className="edt-fig">
            <span className="edt-ic">
              <Duo name="cal" size={18} line />
            </span>
            <span className="edt-fig-text">
              <small>Next pay day</small>
              <b className={e.nextPay ? "num" : undefined}>
                {e.nextPay ? dayMonthYear(e.nextPay) : "Not set"}
                {e.nextPay && cycle.daysLate > 0 && (
                  <em className="late">
                    {cycle.daysLate} {cycle.daysLate === 1 ? "day" : "days"} late
                  </em>
                )}
              </b>
            </span>
          </div>
        </section>

        <div className="edt-tabs" role="tablist" aria-label="Employee" onKeyDown={onTabKey}>
          {TABS.map(([key, label]) => (
            <button key={key} type="button" role="tab" id={`${ids}-t-${key}`} aria-selected={tab === key} aria-controls={`${ids}-p`} tabIndex={tab === key ? 0 : -1} onClick={() => openTab(key)}>
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="edt-panel" role="tabpanel" id={`${ids}-p`} aria-labelledby={`${ids}-t-${tab}`}>
        {tab === "details" && (
          <form
            key={fresh.n}
            className="edt-card"
            noValidate
            onSubmit={(ev) => {
              // sent by hand: React clears a form after its action, which would drop the lists' choices
              ev.preventDefault();
              const data = new FormData(ev.currentTarget);
              startTransition(() => action(data));
            }}
          >
            <input type="hidden" name="companyId" value={companyId} />
            <input type="hidden" name="id" value={e.id} />
            <h3 className="edt-card-h">Personal details</h3>
            {state.error && (
              <p className="edt-msg" role="alert">
                {state.error}
              </p>
            )}

            <PersonalFields
              state={state}
              today={today}
              dob={dob}
              onDob={setDob}
              firstName={file.personal.first || e.name}
              canEdit={canEdit}
              say={say}
              photo={
                <>
                    <Face photo={e.photo} name={e.name} className="edt-photo" />
                    {canEdit && (
                      <>
                        <input ref={photoInput} type="file" accept="image/jpeg,image/png,image/webp" className="sr" tabIndex={-1} aria-hidden="true" onChange={(ev) => choosePhoto(ev.target.files?.[0])} />
                        <button type="button" className="bbtn edt-upload" disabled={busy} onClick={() => photoInput.current?.click()}>
                          <Svg d={UPLOAD} size={16} />
                          {e.photo ? "Change photo" : "Upload photo"}
                        </button>
                        {e.photo && (
                          <button type="button" className="edt-unphoto" disabled={busy} onClick={() => send((data) => setPhotoAction(EMPTY_FORM, data), { photo: "" })}>
                            Remove photo
                          </button>
                        )}
                      </>
                    )}
                </>
              }
            />

            {canEdit && (
              <div className="edt-actions">
                <button type="button" className="bbtn danger" disabled={saving} onClick={() => setAsking(true)}>
                  Delete
                </button>
                <span />
                <button type="button" className="bbtn" disabled={saving} onClick={cancel}>
                  Cancel
                </button>
                <button type="submit" className="bbtn primary" disabled={saving} aria-disabled={saving}>
                  {saving ? "Saving…" : "Save"}
                </button>
              </div>
            )}
          </form>
        )}

        {tab === "employment" && (
          <div className="edt-card">
            <div className="edt-card-h edt-head">
              <h3>Employment</h3>
              {canEdit && (
                <button type="button" className="bbtn" onClick={() => openEdit(e.todo.includes("pay") ? TODO_FIELD.pay : undefined)}>
                  Update
                </button>
              )}
            </div>
            <div className="edt-list">
              <dl>
                <Row label="Employment type">{file.typeLabel}</Row>
                {e.payee === "Contractor" && (
                  <Row label="Employee or contractor" note="From Update; pay runs still pay and tax them as an employee">
                    Contractor
                  </Row>
                )}
                <Row label="Income type" note="Reported through Single Touch Payroll; not used by Payroll yet">
                  {e.income || <None>Not set</None>}
                </Row>
                <Row label="Start date">{file.started ? dayMonthYear(file.started) : <None>Not recorded</None>}</Row>
                <Row label="Classification" note="General Retail Industry Award 2020">
                  {e.cls || <None>Not set</None>}
                </Row>
                <Row label="Pay basis">{e.basis === "salary" ? "Annual salary" : "Hourly rate"}</Row>
                <Row label={e.basis === "salary" ? "Annual salary" : "Hourly rate"} note={e.basis === "salary" ? `${money(e.base)} an hour in pay runs` : undefined}>
                  <span className="num">{money(e.rate)}</span>
                  {e.todo.includes("pay") && <span className="emp-pill todo edt-flag">{TODO_LABEL.pay}</span>}
                </Row>
                <Row label="Ordinary hours a week">{e.hpw ? <span className="num">{e.hpw}</span> : <None>None set: casuals are paid for the hours worked</None>}</Row>
                <Row label="Pay frequency">{e.active ? cycle.freqLabel : <None>Not set</None>}</Row>
                <Row label="Next pay day">{e.nextPay ? dayMonthYear(e.nextPay) : <None>Not set</None>}</Row>
                <Row
                  label="Pay runs"
                  note={e.active ? (e.inRun ? "They are in the open pay run." : undefined) : e.leftOn ? `Left out on ${dayMonthYear(e.leftOn)}.` : "The day they were left out wasn't recorded."}
                >
                  {e.active ? "Included in new pay runs" : "Left out of new pay runs"}
                </Row>
              </dl>
              {(canEdit || e.inRun) && (
                <div className="edt-more">
                  {canEdit && (
                    <button type="button" className="bbtn" disabled={busy} onClick={() => setActive(!e.active)}>
                      {e.active ? "Leave out of pay runs" : "Include in pay runs"}
                    </button>
                  )}
                  {e.inRun && (
                    <Link href={payrollHref} className="bbtn">
                      Open the pay run
                    </Link>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {tab === "taxes" && (
          <div className="edt-card">
            <div className="edt-card-h edt-head">
              <h3>Taxes and super</h3>
              {canEdit && (
                <span className="edt-head-btns">
                  {/* once the income type and TFN are in, Update is the dialog: this keeps the Update page reachable */}
                  {!e.stp && (
                    <Link href={updateHref} className="bbtn">
                      STP details
                    </Link>
                  )}
                  <button type="button" className="bbtn" onClick={() => openUpdate(e.todo.length ? TODO_FIELD[e.todo[0]] : "tfn")}>
                    Update
                  </button>
                </span>
              )}
            </div>
            <div className="edt-list">
              <dl>
                <Row label="Tax file number">
                  <span className="num">{e.tfnMask}</span>
                  {e.todo
                    .filter((t) => t === "tfn" || t === "tfn-check")
                    .map((t) => (
                      <span key={t} className="emp-pill todo edt-flag">
                        {TODO_LABEL[t]}
                      </span>
                    ))}
                </Row>
                <Row label="Tax scale" note={file.tax.why}>
                  {file.tax.scale}
                </Row>
                <Row label="Australian resident for tax">{file.tax.resident ? "Yes" : "No"}</Row>
                <Row label="Tax-free threshold">{file.tax.tft ? "Claimed" : "Not claimed"}</Row>
                <Row label="Medicare levy exemption">{file.tax.medicare === "full" ? "Full" : file.tax.medicare === "half" ? "Half" : "None"}</Row>
                <Row label="Super fund">
                  {e.fund || <None>None on file</None>}
                  {e.todo.includes("fund") && <span className="emp-pill todo edt-flag">{TODO_LABEL.fund}</span>}
                </Row>
                <Row label="Member number">{file.tax.member || <None>None on file</None>}</Row>
                {file.onboarded.map(([label, value]) => (
                  <Row key={label} label={label} note="From their self-onboarding. Payroll's tax figures don't use this yet.">
                    {value}
                  </Row>
                ))}
              </dl>
              <p className="edt-foot">
                {canEdit && "Update changes the TFN and the super fund. "}
                Residency, the tax-free threshold and the Medicare levy exemption are set in a pay run, on its tax details step.
              </p>
            </div>
          </div>
        )}

        {tab === "bank" && <BankTab companyId={companyId} employeeId={e.id} name={e.name} bank={file.bank} canEdit={canEdit} say={say} save={saveBank} />}

        {notYet && (
          <div className="edt-card">
            <h3 className="edt-card-h">{TITLE[tab]}</h3>
            <div className="biz-empty edt-void">
              <b>{notYet[0]}</b>
              <span>{notYet[1]}</span>
            </div>
          </div>
        )}
      </div>

      <section className="edt-card edt-history">
        <button type="button" className="edt-history-h" aria-expanded={history} aria-controls={`${ids}-h`} onClick={() => setHistory(!history)}>
          <Svg d="M9 5l7 7-7 7" size={15} stroke={2.2} />
          <h3>History</h3>
        </button>
        {history && (
          <div id={`${ids}-h`} className="edt-history-list">
            {file.history.length ? (
              <ul>
                {file.history.map((h, i) => (
                  <li key={i}>
                    <span className="num">{dayMonthYear(h.on)}</span>
                    <b>{h.what}</b>
                    <span>{h.by}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p>Nothing recorded yet. Changes made to this employee from now on are listed here, with the day and who made them.</p>
            )}
          </div>
        )}
      </section>

      {edit && createPortal(<EditEmployeeDialog key={edit.n} companyId={companyId} employee={e} focus={edit.focus} onClose={() => setEdit(null)} onSaved={(notice) => (setEdit(null), say(notice))} />, document.body)}
      {asking &&
        createPortal(
          <div className="gen-backdrop" onClick={(ev) => ev.target === ev.currentTarget && !removing && setAsking(false)}>
            <form className="gen-modal edt-ask" role="alertdialog" aria-modal="true" aria-labelledby={`${ids}-ask`} aria-describedby={`${ids}-ask-d`} action={remove}>
              <input type="hidden" name="companyId" value={companyId} />
              <input type="hidden" name="id" value={e.id} />
              <h3 id={`${ids}-ask`}>Delete {e.name}?</h3>
              <p id={`${ids}-ask-d`}>They are taken off this business&apos;s file for good, with their details and history. This can&apos;t be undone. To keep their record, leave them out of pay runs instead (Employment tab).</p>
              {gone.error && (
                <p className="edt-msg" role="alert">
                  {gone.error}
                </p>
              )}
              <div className="edt-ask-foot">
                <button type="button" className="bbtn" autoFocus disabled={removing} onClick={() => setAsking(false)}>
                  Cancel
                </button>
                <button type="submit" className="bbtn danger solid" disabled={removing}>
                  {removing ? "Deleting…" : "Delete"}
                </button>
              </div>
            </form>
          </div>,
          document.body,
        )}
      <div className="biz-toast-slot" role="status">
        {toast && <div className="biz-toast">{toast}</div>}
      </div>
    </div>
  );
}
