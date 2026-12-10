"use client";

import { useEffect, useId, useState, useTransition } from "react";
import { dayMonthYear, type InviteRow } from "@server/payroll";
import { deleteInviteAction, newInviteLinkAction, switchToManualAction } from "@/app/employee-actions";
import { InviteLink } from "@/components/employees/InviteLink";
import { EMPTY_FORM, type FormState } from "@/lib/form-state";

export type InviteAskKind = "manual" | "delete" | "link";
type Action = (prev: FormState, formData: FormData) => Promise<FormState>;

/**
 * The questions behind an invite's menu on the Onboarding list (user request 2026-12-10, from Xero's captures):
 *
 * - "Switch to manual setup", with Xero's words: the invite is cancelled and the person goes to Current, to be set
 *   up by hand (`switchToManualAction`).
 * - "Delete employee": the invite, and anything typed or sent on it, is deleted (`deleteInviteAction`). Xero's
 *   capture shows the menu item only, so this question's words are ours.
 * - "Resend invite" (an "Invite sent" row only; not in the captures, kept from the old Review page so a lost link
 *   doesn't mean inviting again): a new private link, emailed when email is set up and shown once either way
 *   (`newInviteLinkAction`).
 *
 * `onDone` gets the note for the list to show. The actions are props so a preview page can pass its own.
 */
export function InviteAsk({
  kind,
  companyId,
  invite,
  business,
  mailOn,
  onClose,
  onDone,
  manual = switchToManualAction,
  remove = deleteInviteAction,
  relink = newInviteLinkAction,
}: {
  kind: InviteAskKind;
  companyId: string;
  invite: InviteRow;
  business: string;
  /** Email is set up (`.env`): "Resend invite" emails the new link. */
  mailOn: boolean;
  onClose: () => void;
  onDone: (notice: string) => void;
  manual?: Action;
  remove?: Action;
  relink?: Action;
}) {
  const ids = useId();
  const [busy, start] = useTransition();
  const [error, setError] = useState("");
  /** "Resend invite" once it has run: the new link and what happened to its email. */
  const [linked, setLinked] = useState<FormState | null>(null);

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => ev.key === "Escape" && !busy && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onClose]);

  const run = () => {
    const data = new FormData();
    data.set("companyId", companyId);
    data.set("invite", invite.id);
    setError("");
    start(async () => {
      const answer = await (kind === "manual" ? manual : kind === "delete" ? remove : relink)(EMPTY_FORM, data);
      if (answer.error) setError(answer.error);
      else if (kind === "link") setLinked(answer);
      else onDone(answer.notice ?? "");
    });
  };

  const title = kind === "manual" ? "Switch to manual setup" : kind === "delete" ? "Delete employee" : linked?.link ? "New invite link" : "Resend invite";
  const go = kind === "manual" ? "Switch to manual" : kind === "delete" ? "Delete employee" : mailOn ? "Resend invite" : "New link";
  const going = kind === "manual" ? "Switching…" : kind === "delete" ? "Deleting…" : mailOn ? "Sending…" : "Making…";

  return (
    <div className="gen-backdrop" onClick={(ev) => ev.target === ev.currentTarget && !busy && onClose()}>
      <div className={`gen-modal emp-ask${linked?.link ? " wide" : ""}`} role={kind === "link" ? "dialog" : "alertdialog"} aria-modal="true" aria-labelledby={`${ids}-t`} aria-describedby={`${ids}-d`}>
        <div className="emp-ask-h">
          <h3 id={`${ids}-t`}>{title}</h3>
          <button type="button" className="emp-ask-x" aria-label="Close" disabled={busy} onClick={onClose}>
            <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
              <path d="m4 4 10 10M14 4 4 14" />
            </svg>
          </button>
        </div>

        {kind === "manual" && (
          <p id={`${ids}-d`}>
            Switching to manual setup will cancel the self-onboarding invite for this employee. <b>This action cannot be undone.</b> The employee will be added to your &lsquo;Current&rsquo; employee list, and you&apos;ll need to
            manually enter all their details to get them set up for payroll.
          </p>
        )}
        {kind === "delete" && (
          <p id={`${ids}-d`}>
            Deleting {invite.name} cancels their self-onboarding invite
            {invite.status === "progress" ? " and drops what they have filled in so far" : ""}. <b>This action cannot be undone.</b> Nobody is added to Payroll,
            and you can invite them again.
          </p>
        )}
        {kind === "link" &&
          (linked?.link ? (
            <>
              <p id={`${ids}-d`} className={`edt-mailed${linked.mail === "sent" ? " ok" : ""}`} role="status">
                {linked.mail === "sent"
                  ? `A new link is emailed to ${linked.link.email}. The old link no longer works.`
                  : linked.mail === "failed"
                    ? "A new link is made, but the email could not be sent: the mail server refused it. Pass the link on yourself."
                    : "A new link is made. No email was sent: email isn't set up for Payroll yet. Pass the link on yourself."}
              </p>
              <InviteLink {...linked.link} business={business} due={`by ${dayMonthYear(invite.due)}`} emailed={linked.mail === "sent"} />
            </>
          ) : (
            <p id={`${ids}-d`}>
              {mailOn ? `${invite.first} is emailed a new link at ${invite.email}.` : `A new link is made for ${invite.first}, for you to pass on: email isn't set up for Payroll yet.`} It replaces the one they have: the old link stops
              working.
            </p>
          ))}

        {error && (
          <p className="edt-msg" role="alert">
            {error}
          </p>
        )}

        <div className="emp-ask-foot">
          {linked?.link ? (
            <button type="button" className="bbtn primary" autoFocus onClick={onClose}>
              Done
            </button>
          ) : (
            <>
              <button type="button" className="bbtn" autoFocus disabled={busy} onClick={onClose}>
                Cancel
              </button>
              <button type="button" className={`bbtn ${kind === "delete" ? "danger solid" : "primary"}`} disabled={busy} onClick={run}>
                {busy ? going : go}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
