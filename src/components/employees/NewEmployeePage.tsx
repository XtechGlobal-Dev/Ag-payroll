"use client";

import Link from "next/link";
import { startTransition, useActionState, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { OnboardSummary } from "@server/payroll";
import { dayMonthYear } from "@server/payroll";
import { createEmployeeAction, deleteInviteAction, newInviteLinkAction, reviewInviteAction } from "@/app/employee-actions";
import { InviteLink } from "@/components/employees/InviteLink";
import { ARROW_LEFT, PersonalFields, Svg } from "@/components/employees/PersonalFields";
import { EMPTY_FORM, type FormState } from "@/lib/form-state";

/**
 * "New employee" (`/o/[clientId]/employees/new`, user request 2026-12-09 from a reference image): where "Add
 * manually" goes. One "Personal details" card, the same form as an employee's own page (`PersonalFields`) with no
 * photo yet and the address folded under "Enter address manually", then Cancel and Save. Save puts the person on
 * file and opens their own page on Employment, where their pay, TFN and super fund are set (`createEmployeeAction`).
 *
 * With `invite` it is an invite's "Review" (`/o/[clientId]/employees/onboarding/[inviteId]`, user request
 * 2026-12-09): a line about the invite, then their self-onboarding. Once they have sent their details it lists
 * them (the TFN and the account number masked) and the form starts from the personal details they typed; "Add
 * employee" (`reviewInviteAction`) puts all of it on their file and takes the invite off the Onboarding list.
 * Until then it says it is waiting and offers "Resend invite" (`newInviteLinkAction`), which emails them a fresh
 * private link and shows it once (`InviteLink`); while email isn't set up the button is "New link" and only shows
 * it. The firm can still finish the form itself and add them. "Delete invite" asks first.
 */
export interface InviteReview {
  id: string;
  /** Their name, for the title. */
  name: string;
  /** The line about the invite: when it was saved, by whom, when it is due, the income type. */
  about: string;
  /** The form's starting values, by field name. */
  start: Record<string, string>;
  /** Their first name and email, and the business's name, for the link's panel. */
  first: string;
  email: string;
  business: string;
  /** yyyy-mm-dd. */
  due: string;
  /** Email is set up (`.env`): the waiting invite's button emails a new link ("Resend invite"). */
  mailOn: boolean;
  /** What they sent from their own page; null while Payroll is still waiting for it. */
  sent: OnboardSummary | null;
}

/** A label and its value in the list of what an invited person sent. */
function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="edt-row">
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

export function NewEmployeePage({
  companyId,
  today,
  listHref,
  hasRun,
  invite,
  save = invite ? reviewInviteAction : createEmployeeAction,
  remove = deleteInviteAction,
  relink = newInviteLinkAction,
}: {
  companyId: string;
  /** yyyy-mm-dd, from the server. */
  today: string;
  listHref: string;
  /** A pay run is open: the new employee joins it and it goes back to draft. */
  hasRun: boolean;
  /** The invite being reviewed; none on the plain New employee page. */
  invite?: InviteReview;
  /** The form's action (a prop so a preview page can pass one without the sign-in). */
  save?: (prev: FormState, formData: FormData) => Promise<FormState>;
  /** "Delete invite" (a prop for the same reason). */
  remove?: (prev: FormState, formData: FormData) => Promise<FormState>;
  /** "New link" (a prop for the same reason). */
  relink?: (prev: FormState, formData: FormData) => Promise<FormState>;
}) {
  const [sent, action, saving] = useActionState(save, invite ? { values: invite.start } : EMPTY_FORM);
  const [gone, drop, removing] = useActionState(remove, EMPTY_FORM);
  const [linked, makeLink, linking] = useActionState(relink, EMPTY_FORM);
  const [asking, setAsking] = useState(false);
  const [dob, setDob] = useState(invite?.start.dob ?? "");
  const [first, setFirst] = useState(invite?.start.first ?? "");
  const ids = useId();
  const [toast, setToast] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const form = useRef<HTMLFormElement>(null);

  const say = (msg: string) => {
    setToast(msg);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(""), 3500);
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  // a refused Save: go to the first field that needs fixing
  useEffect(() => {
    if (!sent.fieldErrors) return;
    form.current?.querySelector<HTMLElement>("[aria-invalid='true']")?.focus();
  }, [sent]);
  // Delete invite's question closes on Escape
  useEffect(() => {
    if (!asking) return;
    const onKey = (ev: KeyboardEvent) => ev.key === "Escape" && !removing && setAsking(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [asking, removing]);

  return (
    <div className="edt" aria-busy={saving || removing}>
      <form
        ref={form}
        className="edt-card"
        noValidate
        onInput={(ev) => {
          const field = ev.target;
          if (field instanceof HTMLInputElement && field.name === "first") setFirst(field.value.trim());
        }}
        onSubmit={(ev) => {
          // sent by hand: React clears a form after its action, which would drop the lists' choices
          ev.preventDefault();
          if (saving) return;
          const data = new FormData(ev.currentTarget);
          startTransition(() => action(data));
        }}
      >
        <input type="hidden" name="companyId" value={companyId} />
        {invite && <input type="hidden" name="invite" value={invite.id} />}
        {/* the page's head is the card's own first row, so the title doesn't float alone on the page */}
        <header className="edt-top">
          <Link href={listHref} className="edt-back" aria-label={invite ? "Back to Onboarding" : "Back to employees"}>
            <Svg d={ARROW_LEFT} size={18} />
          </Link>
          <div className="edt-top-text">
            <nav className="edt-crumbs" aria-label="Breadcrumb">
              <Link href={listHref.split("?")[0]}>Employees</Link>
              {invite && (
                <>
                  <span aria-hidden="true">›</span>
                  <Link href={listHref}>Onboarding</Link>
                </>
              )}
            </nav>
            <h2>{invite ? `Review ${invite.name}` : "New employee"}</h2>
          </div>
        </header>
        {invite && <p className="edt-invited">{invite.about}</p>}
        {invite?.sent && (
          <div className="edt-sec edt-sent">
            <div className="edt-side">
              <h4>What {invite.first} sent</h4>
              <p>Sent {dayMonthYear(invite.sent.on)} from their private link. Add employee puts all of it on their file.</p>
            </div>
            <dl>
              <Fact label="Tax file number">{invite.sent.tfnMask ? <span className="num">{invite.sent.tfnMask}</span> : <i>Not provided</i>}</Fact>
              <Fact label="Australian resident for tax">{invite.sent.resident ? "Yes" : "No"}</Fact>
              <Fact label="Tax-free threshold">{invite.sent.tft ? "Claimed" : "Not claimed"}</Fact>
              <Fact label="Super fund">{invite.sent.fund || <i>Your default fund (they didn&apos;t nominate one)</i>}</Fact>
              <Fact label="Member number">{invite.sent.member || <i>None given</i>}</Fact>
              <Fact label="Bank account name">{invite.sent.bank.name}</Fact>
              <Fact label="BSB">
                <span className="num">{invite.sent.bank.bsb}</span>
              </Fact>
              <Fact label="Account number">
                <span className="num">{invite.sent.bank.account}</span>
              </Fact>
              {invite.sent.more.map(([label, value]) => (
                <Fact key={label} label={label}>
                  {value}
                </Fact>
              ))}
            </dl>
          </div>
        )}
        {invite && !invite.sent && (
          <div className="edt-sec edt-sent">
            <div className="edt-side">
              <h4>Self-onboarding</h4>
            </div>
            <div className="edt-wait">
              <p>
                <b>Waiting for {invite.first}&apos;s details.</b> They fill them in from their private link, and this page then lists them. You can also finish the form below yourself and add them now.
              </p>
              {linked.link ? (
                <>
                  <p className={`edt-mailed${linked.mail === "sent" ? " ok" : ""}`} role="status">
                    {linked.mail === "sent"
                      ? `A new link is emailed to ${linked.link.email}. The old link no longer works.`
                      : linked.mail === "failed"
                        ? "A new link is made, but the email could not be sent: the mail server refused it. Pass the link on yourself."
                        : "A new link is made. No email was sent: email isn't set up for Payroll yet. Pass the link on yourself."}
                  </p>
                  <InviteLink {...linked.link} business={invite.business} due={`by ${dayMonthYear(invite.due)}`} emailed={linked.mail === "sent"} />
                </>
              ) : (
                <div className="edt-wait-row">
                  <button
                    type="button"
                    className="bbtn"
                    disabled={linking}
                    onClick={() => {
                      const data = new FormData();
                      data.set("companyId", companyId);
                      data.set("invite", invite.id);
                      startTransition(() => makeLink(data));
                    }}
                  >
                    {linking ? (invite.mailOn ? "Sending…" : "Making…") : invite.mailOn ? "Resend invite" : "New link"}
                  </button>
                  <span>
                    {invite.mailOn
                      ? `Emails ${invite.email} a new link. It replaces the one they have: the old link stops working.`
                      : "Lost the link, or never sent it? A new one replaces it: the old link stops working."}
                  </span>
                </div>
              )}
              {linked.error && (
                <p className="edt-msg" role="alert">
                  {linked.error}
                </p>
              )}
            </div>
          </div>
        )}
        <h3 className={`edt-card-h${invite ? " mid" : ""}`}>Personal details</h3>
        {sent.error && (
          <p className="edt-msg" role="alert">
            {sent.error}
          </p>
        )}

        <PersonalFields state={sent} today={today} dob={dob} onDob={setDob} firstName={first} canEdit foldAddress say={say} />

        <div className="edt-actions">
          {invite && (
            <button type="button" className="bbtn danger" disabled={saving} onClick={() => setAsking(true)}>
              Delete invite
            </button>
          )}
          <span className="edt-note">{hasRun && "A pay run is open: they join it, and it goes back to draft."}</span>
          <Link href={listHref} className="bbtn">
            Cancel
          </Link>
          <button type="submit" className="bbtn primary" disabled={saving} aria-disabled={saving}>
            {saving ? "Saving…" : invite ? "Add employee" : "Save"}
          </button>
        </div>
      </form>

      {invite &&
        asking &&
        createPortal(
          <div className="gen-backdrop" onClick={(ev) => ev.target === ev.currentTarget && !removing && setAsking(false)}>
            <form className="gen-modal edt-ask" role="alertdialog" aria-modal="true" aria-labelledby={`${ids}-ask`} aria-describedby={`${ids}-ask-d`} action={drop}>
              <input type="hidden" name="companyId" value={companyId} />
              <input type="hidden" name="invite" value={invite.id} />
              <h3 id={`${ids}-ask`}>Delete {invite.name}&apos;s invite?</h3>
              <p id={`${ids}-ask-d`}>It comes off the Onboarding list and nobody is added to Payroll. This can&apos;t be undone, but you can invite them again.</p>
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
                  {removing ? "Deleting…" : "Delete invite"}
                </button>
              </div>
            </form>
          </div>,
          document.body,
        )}

      {toast &&
        createPortal(
          <div className="biz-toast" role="status">
            {toast}
          </div>,
          document.body,
        )}
    </div>
  );
}
