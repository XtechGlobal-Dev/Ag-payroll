"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Duo } from "@/components/ui/duo-icons";

/**
 * An invited person's self-onboarding link, shown once (user request 2026-12-09). Payroll keeps only the link's
 * hash, so this is the one time it can be copied. When Payroll's own email went out (`emailed`), the link is a
 * spare; when it didn't (email isn't set up in `.env`, or the mail server refused), the firm passes it on itself:
 * "Copy link", or "Email it", which opens the person's own mail app with the link in a message to the invited
 * person. Nothing here leaves the browser. Used after "Send invite" and after "Resend invite" on the Onboarding list.
 */
export function InviteLink({
  url,
  email,
  name,
  business,
  due,
  emailed = false,
  portal = false,
}: {
  url: string;
  email: string;
  name: string;
  business: string;
  /** "by 24 Dec 2026", or blank. */
  due?: string;
  /** Payroll emailed this link to them. */
  emailed?: boolean;
  /** It is their staff portal link, not a self-onboarding one. */
  portal?: boolean;
}) {
  const id = useId();
  const box = useRef<HTMLInputElement>(null);
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const copy = async () => {
    let done = false;
    try {
      await navigator.clipboard.writeText(url);
      done = true;
    } catch {
      // no clipboard access (an old browser, or the page isn't the focused one): select it for Ctrl+C instead
      box.current?.focus();
      box.current?.select();
      try {
        done = document.execCommand("copy");
      } catch {
        done = false;
      }
    }
    setCopied(done);
    clearTimeout(timer.current);
    if (done) timer.current = setTimeout(() => setCopied(false), 2600);
  };

  const subject = portal ? `Your payslips and leave at ${business}` : `Your details for ${business}`;
  const again = portal ? "invite them to the staff portal again" : `use "Resend invite" in ${name}'s menu under Onboarding`;
  const body = (portal ? [`Hi ${name},`, "", `${business} has set up a page for you: your payslips, your leave and your timesheets. Open it here:`, url, "", "Choose a password the first time, and keep this link: it is how you get back in. Please don't pass it on."] : [
    `Hi ${name},`,
    "",
    `${business} needs a few details from you before your first pay: your address and contact details, your tax file number, your super fund and your bank account.`,
    "",
    `Fill them in here${due ? ` ${due}` : ""}:`,
    url,
    "",
    "The link is private to you, so please don't pass it on. It takes about five minutes.",
  ]).join("\n");
  const mailto = `mailto:${encodeURIComponent(email).replace(/%40/g, "@")}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

  return (
    <div className="inv-share">
      <label htmlFor={id}>{name}&apos;s private link</label>
      <div className="inv-share-row">
        <input id={id} ref={box} className="inv-input num" readOnly value={url} onFocus={(e) => e.currentTarget.select()} aria-describedby={`${id}-d`} />
        <button type="button" className="bbtn primary" onClick={copy}>
          <Duo name={copied ? "check" : "copy"} size={16} line />
          {copied ? "Copied" : "Copy link"}
        </button>
        {!emailed && (
          <a className="bbtn" href={mailto}>
            Email it
          </a>
        )}
      </div>
      <p className="inv-share-d" id={`${id}-d`}>
        {emailed ? (
          <>
            This is the same link as in the email to {email}, in case you want to pass it on another way. Payroll keeps no copy of it, so it can&apos;t be shown again. To send a new one, {again}; the old link then stops working.
          </>
        ) : (
          <>
            <b>Copy it now.</b> Payroll keeps no copy of this link, so it can&apos;t be shown again. If it gets lost, {again} to make a new one; the old link then stops working. &quot;Email it&quot;
            opens your own mail app with a message to {email}.
          </>
        )}
      </p>
      <span className="sr" role="status">
        {copied ? "Link copied." : ""}
      </span>
    </div>
  );
}
