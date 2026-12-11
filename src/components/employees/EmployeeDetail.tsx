"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { startTransition, useCallback, useEffect, useId, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { dayMonthYear, initials, money, PHOTO_MAX_CHARS, todoNote, type EmployeeFile, type EmployeeFileRow, type EmployeeTabKey, type PayCycle } from "@server/payroll";
import { deleteEmployeeAction, employeeTabAction, setPhotoAction, updatePersonalAction } from "@/app/employee-actions";
import { BankTab } from "@/components/employees/BankTab";
import { TodoPill } from "@/components/employees/EmployeesPage";
import { useMenu } from "@/components/employees/NewEmployeeButton";
import { PortalDialog, PortalRemove, portalText } from "@/components/employees/PortalDialog";
import { ARROW_LEFT, CHEVRON, PersonalFields, Svg, UPLOAD } from "@/components/employees/PersonalFields";
import { EmploymentTab } from "@/components/employees/tabs/EmploymentTab";
import { filesApi, FilesTab, type FilesApi } from "@/components/employees/tabs/FilesTab";
import { Ask, CardHead, History, type RunOp, type TabProps } from "@/components/employees/tabs/kit";
import { LeaveTab } from "@/components/employees/tabs/LeaveTab";
import { NotesTab } from "@/components/employees/tabs/NotesTab";
import { OpeningTab } from "@/components/employees/tabs/OpeningTab";
import { PayslipsTab } from "@/components/employees/tabs/PayslipsTab";
import type { Employer } from "@/components/payslip/Slip";
import { TaxesTab } from "@/components/employees/tabs/TaxesTab";
import { TemplateTab } from "@/components/employees/tabs/TemplateTab";
import { Duo, type DuoName } from "@/components/ui/duo-icons";
import { EMPTY_FORM, type FormState } from "@/lib/form-state";
import { useSave } from "@/lib/use-save";

type Tab = EmployeeTabKey | "files" | "notes";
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
  employment: "Employment information",
  taxes: "Tax details",
  leave: "Leave",
  bank: "Bank accounts",
  payslips: "Payslip history",
  template: "Pay template",
  opening: "Opening balances",
  files: "Files",
  notes: "Notes",
};

/** Where each missing detail of "Update details" is filled in. */
const FIX_TAB: Record<string, Tab> = { pay: "template", tfn: "taxes", fund: "employment" };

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
        <b className={shown ? "num" : "edt-dots"}>{shown ? value : "••••••"}</b>
      </span>
      <button type="button" className="edt-view" aria-pressed={shown} aria-label={`${shown ? "Hide" : "View"} ${label.toLowerCase()}`} onClick={() => setShown(!shown)}>
        <Duo name="eye" size={15} />
        {shown ? "Hide" : "View"}
      </button>
    </div>
  );
}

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
 * portal, where they can be invited) and Emergency contact, then Delete, Cancel and Save. The other nine tabs work as Xero's do (user request 2026-12-10), each in `tabs/`; their Saves go through
 * one action (`employeeTabAction`), and what a tab keeps that the pay run doesn't use yet, it says. "Update
 * details" opens the tab of the first missing detail. Leaving a tab with something typed but not saved asks first.
 * View-only people see everything and can change nothing.
 */
export function EmployeeDetail({
  companyId,
  file,
  cycle,
  today,
  canEdit,
  listHref,
  payrollHref,
  employer,
  me,
  mailOn = false,
  files,
  save = updatePersonalAction,
  runTab,
  fileApi,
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
  /** The business, as its payslips name it. */
  employer: Employer;
  /** The signed-in person's name. */
  me: string;
  /** Payroll can send email. */
  mailOn?: boolean;
  /** What is on the Files tab; null until the database has a place for files. */
  files: EmployeeFileRow[] | null;
  /** The other tabs' Saves, and the files (props for the same reason). */
  runTab?: RunOp;
  fileApi?: FilesApi;
}) {
  const e = file.entry;
  const params = useSearchParams();
  const tabParam = params.get("tab");
  const tab: Tab = TABS.find(([key]) => key === tabParam)?.[0] ?? "details";
  const [sent, action, saving] = useSave(save);
  const [gone, remove, removing] = useSave(deleteEmployeeAction);
  const [dob, setDob] = useState(file.personal.dob);
  /** Cancel: the answer being set aside, and a fresh form (`n`) showing what is on file. */
  const [fresh, setFresh] = useState<{ dropped: FormState; n: number }>({ dropped: EMPTY_FORM, n: 0 });
  /** Where they were going when something typed wasn't saved: another tab, or another page. */
  const [leaving, setLeaving] = useState<{ tab: Tab } | { href: string } | null>(null);
  const [asking, setAsking] = useState(false);
  const [portal, setPortal] = useState<"invite" | "remove" | null>(null);
  const [toast, setToast] = useState("");
  const [busy, start] = useTransition();
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const dirty = useRef(false);
  /** The same, for the card's head to show. */
  const [unsaved, setUnsaved] = useState(false);
  const router = useRouter();
  const photoInput = useRef<HTMLInputElement>(null);
  const who = useMenu();
  const ids = useId();

  const onDirty = useCallback((on: boolean) => {
    dirty.current = on;
    setUnsaved(on);
  }, []);

  // what was typed comes back after a refused Save; otherwise the form shows what is on file
  const refused = sent !== fresh.dropped && !!(sent.fieldErrors || sent.error);
  const state: FormState = refused ? { ...sent, values: sent.values ?? file.personal } : { values: file.personal };
  const cancel = () => {
    setFresh({ dropped: sent, n: fresh.n + 1 });
    setDob(file.personal.dob);
    onDirty(false);
  };

  const say = (msg: string, ms = 3500) => {
    setToast(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), ms);
  };
  useEffect(() => () => clearTimeout(toastTimer.current), []);
  useEffect(() => {
    if (sent.notice) {
      say(sent.notice);
      onDirty(false);
    }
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
    const still = needs ? ` They still need ${needs}: press Update details to add ${e.todo.length > 1 ? "them" : "it"}.` : "";
    if (added) say(`${e.name} is added${e.inRun ? " and joined the open pay run" : ""}.${still}`);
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

  useEffect(() => {
    const onLeave = (ev: BeforeUnloadEvent) => dirty.current && ev.preventDefault();
    window.addEventListener("beforeunload", onLeave);
    return () => window.removeEventListener("beforeunload", onLeave);
  }, []);
  /** A link out of the page, while something isn't saved: ask first. */
  const guardLink = (ev: React.MouseEvent) => {
    const a = (ev.target as HTMLElement).closest?.("a[href]") as HTMLAnchorElement | null;
    if (!dirty.current || !a || a.target === "_blank" || a.hasAttribute("download")) return;
    ev.preventDefault();
    ev.stopPropagation();
    setLeaving({ href: a.getAttribute("href") ?? "" });
  };
  const leave = () => {
    const to = leaving;
    onDirty(false);
    setLeaving(null);
    if (!to) return;
    if ("href" in to) return router.push(to.href);
    cancel();
    openTab(to.tab);
  };

  const openTab = (v: Tab) => {
    if (v === tab) return;
    if (dirty.current) return setLeaving({ tab: v });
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

  /** Send the photo and say what the server answered. */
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
  /** The Update page (their income type, and their TFN or TFN exemption); its back button comes back here. */
  const updateHref = `${listHref}/${encodeURIComponent(e.id)}/update?from=file`;
  /** "Update details": the Update page while the income type or the TFN is what's missing, else the tab of what is. */
  const fix = (field: string) => {
    if (!e.stp) return openTab(FIX_TAB[field] ?? "details");
    if (dirty.current) return setLeaving({ href: updateHref });
    router.push(updateHref);
  };

  const history = tab !== "files" && tab !== "notes" && <History key={tab} entries={file.history} tab={tab} />;
  const tabProps: TabProps = { file, run: runTab ?? ((op, data) => employeeTabAction(companyId, e.id, op, data)), canEdit, today, say, onDirty, history };
  const api = fileApi ?? filesApi(companyId, e.id, () => router.refresh());

  return (
    <div className="edt empx" aria-busy={busy || saving || removing} onClickCapture={guardLink}>
      {portal === "invite" && <PortalDialog companyId={companyId} business={employer.name} people={[e]} mailOn={mailOn} onClose={() => setPortal(null)} />}
      {portal === "remove" && <PortalRemove companyId={companyId} person={e} say={say} onClose={() => setPortal(null)} />}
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
          <TodoPill active={e.active} todo={e.todo} onOpen={canEdit ? fix : undefined} />
        </div>
      </header>

      <section className="edt-strip" aria-label="Summary">
        <div className="edt-who" ref={who.wrap}>
          {file.others.length ? (
            <button ref={who.button} type="button" className="edt-pick" aria-haspopup="menu" aria-expanded={who.open} onClick={() => who.setOpen(!who.open)}>
              <Face photo={e.photo} name={e.name} className="edt-av" />
              <span className="edt-pick-text">
                <small>Employee</small>
                <b>{e.name}</b>
              </span>
              <Svg d={CHEVRON} size={15} stroke={2.2} />
            </button>
          ) : (
            <div className="edt-pick">
              <Face photo={e.photo} name={e.name} className="edt-av" />
              <span className="edt-pick-text">
                <small>Employee</small>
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
        <Hidden icon="note" label={e.basis === "salary" ? "Annual salary" : "Hourly rate"} value={money(e.rate)} />
        <Hidden icon="up" label="Earnings YTD" value={money(file.ytd.amount)} />
        <div className="edt-fig">
          <span className="edt-ic">
            <Duo name="cal" size={18} line />
          </span>
          <span className="edt-fig-text">
            <small>Next pay day</small>
            <b className={e.nextPay ? "num" : undefined}>{e.nextPay ? dayMonthYear(e.nextPay) : "Not set"}</b>
          </span>
          {e.nextPay && e.onCycle && (cycle.daysLate > 0 || cycle.daysToPay >= 0) && (
            <span className={`edt-when${cycle.daysLate > 0 ? " late" : ""}`}>
              {cycle.daysLate > 0 ? `${cycle.daysLate} ${cycle.daysLate === 1 ? "day" : "days"} late` : cycle.daysToPay === 0 ? "Today" : cycle.daysToPay === 1 ? "Tomorrow" : `In ${cycle.daysToPay} days`}
            </span>
          )}
        </div>
      </section>

      <div className="edt-tabs" role="tablist" aria-label="Employee" onKeyDown={onTabKey}>
        {TABS.map(([key, label]) => (
          <button key={key} type="button" role="tab" id={`${ids}-t-${key}`} aria-selected={tab === key} aria-controls={`${ids}-p`} tabIndex={tab === key ? 0 : -1} onClick={() => openTab(key)}>
            {label}
          </button>
        ))}
      </div>

      <div className="edt-panel" role="tabpanel" id={`${ids}-p`} aria-labelledby={`${ids}-t-${tab}`}>
        {tab === "details" && (
          <form
            key={fresh.n}
            className="edt-form"
            noValidate
            onInput={() => onDirty(true)}
            onSubmit={(ev) => {
              // sent by hand: React clears a form after its action, which would drop the lists' choices
              ev.preventDefault();
              const data = new FormData(ev.currentTarget);
              startTransition(() => action(data));
            }}
          >
            <input type="hidden" name="companyId" value={companyId} />
            <input type="hidden" name="id" value={e.id} />
            <div className="edt-card">
              <CardHead title="Personal details" dirty={canEdit ? unsaved : undefined} />
              {state.error && (
                <p className="edt-msg" role="alert">
                  {state.error}
                </p>
              )}

              <PersonalFields
                state={state}
                today={today}
                dob={dob}
                onDob={(d) => (setDob(d), onDirty(true))}
                firstName={file.personal.first || e.name}
                canEdit={canEdit}
                say={say}
                portal={
                  <div className="edt-full st-portal">
                    <span>
                      <b>Staff portal</b>
                      {portalText(e)}
                    </span>
                    {canEdit && (
                      <>
                        <button type="button" className="bbtn" onClick={() => (e.email ? setPortal("invite") : say("Add their email address and save it first."))}>
                          {e.portal.state === "none" ? "Invite to staff portal" : "New link"}
                        </button>
                        {e.portal.state !== "none" && (
                          <button type="button" className="bbtn danger" onClick={() => setPortal("remove")}>
                            Remove access
                          </button>
                        )}
                      </>
                    )}
                  </div>
                }
                photo={
                  <div className="edt-photo-card">
                    <Face photo={e.photo} name={e.name} className="edt-photo" />
                    {canEdit && (
                      <div className="edt-photo-do">
                        {/* saved as soon as it is chosen, so it never counts as something typed and not saved */}
                        <input ref={photoInput} type="file" accept="image/jpeg,image/png,image/webp" className="sr" tabIndex={-1} aria-hidden="true" onInput={(ev) => ev.stopPropagation()} onChange={(ev) => choosePhoto(ev.target.files?.[0])} />
                        <button type="button" className="bbtn edt-upload" disabled={busy} onClick={() => photoInput.current?.click()}>
                          <Svg d={UPLOAD} size={16} />
                          {busy ? "Saving…" : e.photo ? "Change photo" : "Upload photo"}
                        </button>
                        {e.photo ? (
                          <button type="button" className="edt-unphoto" disabled={busy} onClick={() => send((data) => setPhotoAction(EMPTY_FORM, data), { photo: "" })}>
                            Remove photo
                          </button>
                        ) : (
                          <small>JPEG, PNG or WebP</small>
                        )}
                      </div>
                    )}
                  </div>
                }
              />
            </div>

            {history}

            {canEdit && (
              <div className="edt-card edt-actions edt-bar">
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

        {tab === "employment" && <EmploymentTab {...tabProps} me={me} payrollHref={payrollHref} settingsHref={`/o/${companyId}/settings`} openTemplate={() => openTab("template")} />}
        {tab === "taxes" && <TaxesTab {...tabProps} />}
        {tab === "leave" && <LeaveTab {...tabProps} payrollHref={payrollHref} state={employer.state ?? ""} />}
        {tab === "bank" && <BankTab {...tabProps} />}
        {tab === "payslips" && <PayslipsTab file={file} today={today} employer={employer} payrollHref={payrollHref} />}
        {(tab === "leave" || tab === "payslips") && history}
        {tab === "template" && <TemplateTab {...tabProps} companyId={companyId} />}
        {tab === "opening" && <OpeningTab {...tabProps} openEmployment={() => openTab("employment")} />}
        {tab === "files" && <FilesTab files={files} api={api} canEdit={canEdit} say={say} />}
        {tab === "notes" && <NotesTab {...tabProps} />}
      </div>

      {leaving && <Ask title="Leave without saving?" text="What you typed on this tab isn't saved. It is lost if you leave." yes="Leave without saving" onYes={leave} onClose={() => setLeaving(null)} />}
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
