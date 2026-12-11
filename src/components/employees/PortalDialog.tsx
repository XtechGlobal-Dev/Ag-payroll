"use client";

import { useState } from "react";
import { dayMonthYear, type RosterEntry } from "@server/payroll";
import { portalAction } from "@/app/employee-actions";
import { Ask, Dialog, Note, Problem, useOp } from "@/components/employees/tabs/kit";
import { InviteLink } from "@/components/employees/InviteLink";
import type { FormState } from "@/lib/form-state";

type Person = Pick<RosterEntry, "id" | "name" | "first" | "email" | "portal">;
interface Made {
  person: Person;
  answer: FormState;
}

/** Where someone stands with the staff portal, in words. */
export function portalText({ portal }: Pick<RosterEntry, "portal">): string {
  if (portal.state === "none") return "Not invited";
  if (portal.state === "invited") return `Invited ${dayMonthYear(portal.on)}, no password chosen yet`;
  return portal.seen ? `Has access, last signed in ${dayMonthYear(portal.seen)}` : "Has access";
}

/**
 * Invite to the staff portal (2026-12-11, from Xero Me): the people ticked in the list, or the one whose page it is.
 * Each gets their own private link, emailed when Payroll can send email and shown once either way. Someone who has
 * access already gets a new link, and the old one stops working.
 */
export function PortalDialog({ companyId, business, people, mailOn, onClose }: { companyId: string; business: string; people: readonly Person[]; mailOn: boolean; onClose: () => void }) {
  const [made, setMade] = useState<Made[] | null>(null);
  const [busy, setBusy] = useState(false);
  const able = people.filter((p) => p.email);
  const without = people.filter((p) => !p.email);
  const again = able.filter((p) => p.portal.state !== "none");
  const names = (list: readonly Person[]) => (list.length > 3 ? `${list.length} employees` : list.map((p) => p.name).join(", "));

  const invite = async () => {
    setBusy(true);
    const out: Made[] = [];
    // one at a time: each is a save of the same document
    for (const person of able) out.push({ person, answer: await portalAction(companyId, person.id, "invite").catch(() => ({ error: "That didn't go through. Check your connection and try again." })) });
    setBusy(false);
    setMade(out);
  };

  return (
    <Dialog
      title={made ? "Staff portal links" : people.length === 1 ? `Invite ${people[0].name} to the staff portal` : "Invite to the staff portal"}
      wide
      busy={busy}
      onClose={onClose}
      foot={
        made ? (
          <button type="button" className="bbtn primary" onClick={onClose}>
            Done
          </button>
        ) : (
          <>
            <button type="button" className="bbtn" disabled={busy} onClick={onClose}>
              Cancel
            </button>
            <button type="button" className="bbtn primary" disabled={busy || !able.length} onClick={invite}>
              {busy ? "Inviting…" : able.length > 1 ? `Invite ${able.length} employees` : again.length ? "Make a new link" : "Invite"}
            </button>
          </>
        )
      }
    >
      <div className="et-form">
        {made ? (
          made.map(({ person, answer }) => (
            <div key={person.id} className="st-made">
              <Problem error={answer.error && `${person.name}: ${answer.error}`} />
              {answer.link && (
                <InviteLink
                  {...answer.link}
                  business={business}
                  emailed={answer.mail === "sent"}
                  portal
                />
              )}
              {answer.mail === "failed" && <Note tone="warn">The email couldn&apos;t be sent. Pass the link on yourself.</Note>}
            </div>
          ))
        ) : (
          <>
            <p className="st-say">
              In the staff portal, employees see their payslips and leave, send in leave requests and timesheets, and keep their contact details up to date. They choose a password the first time.
            </p>
            {able.length > 0 && <p className="st-say">{mailOn ? `A private link is emailed to ${names(able)}.` : `A private link is made for ${names(able)}, for you to pass on: email isn't set up for Payroll yet.`}</p>}
            {again.length > 0 && <Note tone="warn">{again.length === 1 ? `${again[0].name} has been invited already.` : `${names(again)} have been invited already.`} A new link replaces the old one, and they choose a new password.</Note>}
            {without.length > 0 && <Note tone="warn">{names(without)} can&apos;t be invited without an email address. Add it in their details first.</Note>}
          </>
        )}
      </div>
    </Dialog>
  );
}

/** Asks before someone's way in is taken away. */
export function PortalRemove({ companyId, person, say, onClose }: { companyId: string; person: Person; say: (msg: string) => void; onClose: () => void }) {
  const op = useOp((name) => portalAction(companyId, person.id, name), say);
  return (
    <Ask
      title="Remove staff portal access?"
      text={`${person.name}'s link and password stop working straight away. Their payslips and leave stay on file, and you can invite them again.`}
      yes={op.busy ? "Removing…" : "Remove access"}
      busy={op.busy}
      error={op.error}
      onYes={() => op.send("remove", null, onClose)}
      onClose={onClose}
    />
  );
}
