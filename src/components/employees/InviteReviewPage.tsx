"use client";

import Link from "next/link";
import { startTransition, useActionState, useEffect, useId, useState } from "react";
import { createPortal } from "react-dom";
import { dayMonthYear, type FirmReview } from "@server/payroll";
import { approveInviteAction, rejectInviteAction, showInviteAccountAction } from "@/app/employee-actions";
import { Ico } from "@/components/employees/InvitePage";
import { Duo } from "@/components/ui/duo-icons";
import { EMPTY_FORM, type FormState } from "@/lib/form-state";

type Kind = FirmReview["groups"][number]["kind"];

/** Each group's picture and its tile's colour, as in the design: blue, amber, teal, violet. */
const LOOK: Record<Kind, { icon: Parameters<typeof Ico>[0]["name"]; tone: string }> = {
  personal: { icon: "person", tone: "" },
  tax: { icon: "tax", tone: " amber" },
  super: { icon: "fund", tone: " teal" },
  bank: { icon: "bank", tone: " violet" },
};

/** The two outside pages "Next steps" points to. */
const ATO_ONLINE_SERVICES = "https://onlineservices.ato.gov.au/business/";
const SUPER_FUND_LOOKUP = "https://superfundlookup.gov.au/";

/** A link to an outside page, in a new tab, with the small arrow. */
function Out({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a className="inv-link" href={href} target="_blank" rel="noreferrer">
      {children}
      <Duo name="ext" size={13} stroke={2.2} />
      <span className="sr"> (opens in a new tab)</span>
    </a>
  );
}

const initials = (name: string) => (name.match(/[A-Za-z0-9]+/g) ?? []).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "?";

/**
 * "Review employee onboarding details" (`/o/[clientId]/employees/onboarding/[inviteId]`): what an invited person
 * sent, read only, for the firm to approve. Its parts are Xero's (user request 2026-12-10, from captures); **its
 * look is the user's design image of 2026-12-10** ("update UI"; sizes about a fifth under the image's). It replaced
 * my first version, one card with a centred 560px column, a party picture and a "Next steps" box: the design has
 * none of those, so don't bring them back.
 *
 * On the page itself: a close button, the crumbs "Employees › Onboarding" and the title. Then a card about the
 * person (their initials in a blue tile, their name, "<Name> has completed their onboarding…", and three tags:
 * Employee, the invite's income type, the day they sent it) with a green "Ready to review" pill. Then a card per
 * group (Personal information, Tax information in amber, Superannuation in teal, Bank information in violet), each
 * with a picture tile, a name and a line, and the answers as label over value in three columns (`firmReviewOf`;
 * an answer not given says "Not given" in grey). Beside them, staying in view, the "Next steps" card (user request
 * 2026-12-10, with Xero's capture of the box: "this is missing, build it at the side"): what happens after Save,
 * the other information the firm still has to provide, and "Employee Superannuation", with Xero's words. It names
 * only what Payroll has: Xero's Leave and Pay template lines and "a copy … under Notes" are left out. Under 1240px
 * it goes under the cards. A card at the foot of the window has the pay run note, "Reject and discard" and "Save
 * and continue" (puts them on file with all of it and opens their employee page).
 *
 * "Reject and discard" asks first with Xero's "Reject employee onboarding" question: what they sent is deleted for
 * good, and the person is added to Current to be set up by hand (`rejectInviteAction`).
 *
 * Real data in the design's places: the TFN stays masked. The bank account number is masked on the page; the
 * design's "Show" fetches it on the press (`showInviteAccountAction`) and "Hide" drops it again. With no TFN the
 * row says "Not provided" with the design's "Add later" tag. A self-managed fund's account number has no Show.
 */
export function InviteReviewPage({
  companyId,
  inviteId,
  listHref,
  review,
  income,
  hasRun,
  save = approveInviteAction,
  remove = rejectInviteAction,
  reveal = showInviteAccountAction,
}: {
  companyId: string;
  inviteId: string;
  /** The Onboarding list. */
  listHref: string;
  review: FirmReview;
  /** The income type chosen on the invite ("Salary and wages"), for the tag under their name. */
  income: string;
  /** A pay run is open: the new employee joins it and it goes back to draft. */
  hasRun: boolean;
  /** "Save and continue" (a prop so a preview page can pass one without the sign-in). */
  save?: (prev: FormState, formData: FormData) => Promise<FormState>;
  /** "Reject and discard" (a prop for the same reason). */
  remove?: (prev: FormState, formData: FormData) => Promise<FormState>;
  /** "Show" beside the bank account number (a prop for the same reason). */
  reveal?: (formData: FormData) => Promise<{ account?: string; error?: string }>;
}) {
  const [saved, approve, saving] = useActionState(save, EMPTY_FORM);
  const [gone, drop, removing] = useActionState(remove, EMPTY_FORM);
  const [asking, setAsking] = useState(false);
  // the whole bank account number, once "Show" has fetched it; "" while it is hidden
  const [account, setAccount] = useState("");
  const [fetching, setFetching] = useState(false);
  const [showErr, setShowErr] = useState("");
  const ids = useId();
  const busy = saving || removing;

  // the question closes on Escape
  useEffect(() => {
    if (!asking) return;
    const onKey = (ev: KeyboardEvent) => ev.key === "Escape" && !removing && setAsking(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [asking, removing]);

  const body = () => {
    const data = new FormData();
    data.set("companyId", companyId);
    data.set("invite", inviteId);
    return data;
  };
  const send = (action: (data: FormData) => void) => startTransition(() => action(body()));

  const toggleAccount = async () => {
    if (account) return setAccount("");
    setFetching(true);
    setShowErr("");
    try {
      const got = await reveal(body());
      if (got.account) setAccount(got.account);
      else setShowErr(got.error ?? "Couldn't show it. Try again.");
    } catch {
      setShowErr("Couldn't show it. Try again.");
    } finally {
      setFetching(false);
    }
  };

  /** "Next steps": what the firm still has to add on the employee's own page, from what was (and wasn't) sent. */
  const todo: [Parameters<typeof Ico>[0]["name"], string, string][] = [["case", "Employment information", "Employment basis, award classification and pay rate"]];
  if (!review.hasTfn)
    todo.push([
      "tax",
      "Taxes",
      review.noTfn === "waiting"
        ? `${review.first} has indicated that they are awaiting their Tax File Number (TFN). You will need to follow up with them to get this information prior to their first pay run.`
        : review.noTfn === "pension"
          ? `${review.first} has indicated that they receive a pension, benefit or allowance, so they gave no Tax File Number (TFN).`
          : review.noTfn === "declined"
            ? `${review.first} has chosen not to provide a Tax File Number (TFN), so tax is withheld at the highest rate until they give one.`
            : `${review.first} didn't give a Tax File Number (TFN). Add it when they have it.`,
    ]);
  if (review.super === "default") todo.push(["fund", "Super fund", "Add the fund their super is paid into"]);

  const sub: Record<Kind, string> = {
    personal: "Basic information, address, contact and emergency contact",
    tax: "Tax file number, residency and withholding",
    super: review.super === "default" ? `${review.first} didn't nominate a fund` : review.super === "smsf" ? `${review.first}'s self-managed super fund` : `The fund ${review.first} chose`,
    bank: "Where their pay goes",
  };

  return (
    <div className="rvw rvw2" aria-busy={busy}>
      <header className="inv2-head">
        <Link href={listHref} className="edt-back" aria-label="Close and go back to Onboarding">
          <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
            <path d="m4 4 10 10M14 4 4 14" />
          </svg>
        </Link>
        <div className="edt-top-text">
          <nav className="edt-crumbs" aria-label="Breadcrumb">
            <Link href={listHref.split("?")[0]}>Employees</Link>
            <span aria-hidden="true">›</span>
            <Link href={listHref}>Onboarding</Link>
          </nav>
          <h2>Review employee onboarding details</h2>
        </div>
      </header>

      <div className="rvw2-cols">
        <div className="rvw2-main">
      <section className="edt-card rvw2-hero" aria-labelledby={`${ids}-who`}>
        <span className="rvw2-av" aria-hidden="true">
          {initials(review.name)}
        </span>
        <div className="rvw2-who">
          <h3 id={`${ids}-who`}>{review.name}</h3>
          <p>{review.first} has completed their onboarding and the details are ready for you to review.</p>
          <ul className="rvw2-tags" aria-label="About this request">
            <li>
              <Ico name="case" size={14} />
              Employee
            </li>
            {income && <li>{income}</li>}
            <li>
              <Ico name="clock" size={14} />
              Submitted {dayMonthYear(review.on)}
            </li>
          </ul>
        </div>
        <span className="rvw2-ready">
          <i>
            <Ico name="tick" size={12} stroke={3} />
          </i>
          Ready to review
        </span>
      </section>

      {review.groups.map((group, g) => {
        const look = LOOK[group.kind];
        const many = group.cards.length > 1;
        return (
          <section className="edt-card rvw2-card" key={group.kind} aria-labelledby={`${ids}-g${g}`}>
            <div className="rvw2-card-h">
              <span className={`inv2-tile${look.tone}`}>
                <Ico name={look.icon} size={20} />
              </span>
              <div className="inv2-card-t">
                <h3 id={`${ids}-g${g}`}>{group.title}</h3>
                <p>{sub[group.kind]}</p>
              </div>
            </div>
            {group.cards.map((card) => (
              <div className="rvw2-sec" key={card.title}>
                {many && <h4>{card.title}</h4>}
                {card.none && card.rows.every(([, v]) => !v) ? (
                  <p className="rvw2-none">{card.none}</p>
                ) : (
                  <dl>
                    {card.rows.map(([label, value]) => {
                      const isAccount = group.kind === "bank" && label === "Bank account number" && !!value;
                      const shown = isAccount && account ? account : value;
                      return (
                        <div key={label}>
                          <dt>{label}</dt>
                          <dd className={!shown ? "none" : /^[\d•\s$.+-]+$/.test(shown) ? "num" : undefined}>
                            {shown || "Not given"}
                            {group.kind === "tax" && label === "Tax file number" && !review.hasTfn && <span className="rvw2-later">Add later</span>}
                            {isAccount && (
                              <button type="button" className="rvw2-show" aria-pressed={!!account} disabled={fetching} onClick={toggleAccount}>
                                <Ico name="eye" size={14} />
                                {account ? "Hide" : fetching ? "Showing…" : "Show"}
                              </button>
                            )}
                            {isAccount && showErr && (
                              <span className="rvw2-err" role="alert">
                                {showErr}
                              </span>
                            )}
                          </dd>
                        </div>
                      );
                    })}
                  </dl>
                )}
              </div>
            ))}
          </section>
        );
      })}
        </div>

        <aside className="edt-card rvw2-next" aria-labelledby={`${ids}-next`}>
          <h3 id={`${ids}-next`}>Next steps</h3>
          <p>Once you approve and save these details, you&apos;ll be taken to the employee file to complete their setup.</p>

          <h4>Other information you need to provide</h4>
          <ul className="rvw2-todo">
            {todo.map(([icon, name, what]) => (
              <li key={name}>
                <span className="inv2-prev-ic">
                  <Ico name={icon} size={16} />
                </span>
                <span>
                  <b>{name}</b>
                  <small>{what}</small>
                </span>
              </li>
            ))}
          </ul>

          <h4>Employee Superannuation</h4>
          <div className="rvw2-super">
            {review.super !== "default" ? (
              <>
                <p>
                  {review.first} has nominated {review.super === "smsf" ? "a self-managed super fund" : "an existing super fund"}.
                </p>
                <p>
                  To ensure your superannuation payments are secure and compliant, you may choose to confirm the fund&apos;s details. You are able to verify the fund&apos;s compliance status yourself by using the{" "}
                  <Out href={SUPER_FUND_LOOKUP}>ATO&apos;s Super Fund Lookup tool</Out>.
                </p>
              </>
            ) : review.noFund ? (
              <>
                <p>{review.first} has indicated they do not have an existing super fund membership.</p>
                <p>
                  Before setting up a new account for them in your default fund, <b>you may want to check for a stapled super fund.</b>
                </p>
                <p>
                  You can check for a stapled fund using the <Out href={ATO_ONLINE_SERVICES}>ATO&apos;s online services for employers</Out>
                </p>
                <ul>
                  <li>
                    <b>If the check confirms no stapled fund exists:</b> Proceed with setting up a new account for them with your default fund.
                  </li>
                  <li>
                    <b>If the ATO returns a stapled fund:</b> You may want to have a conversation with your employee to check which fund they want to use for their contributions.
                  </li>
                </ul>
              </>
            ) : (
              <p>{review.first} hasn&apos;t nominated a super fund of their own, so their super goes to your default fund.</p>
            )}
          </div>
        </aside>
      </div>

      <div className="edt-card rvw-foot">
        <p role={saved.error ? "alert" : "status"} className={saved.error ? "bad" : hasRun ? "run" : undefined}>
          {saved.error || (hasRun && "A pay run is open: they join it, and it goes back to draft.")}
        </p>
        <button type="button" className="rvw-reject" disabled={busy} onClick={() => setAsking(true)}>
          Reject and discard
        </button>
        <button type="button" className="bbtn primary" disabled={busy} aria-disabled={busy} onClick={() => send(approve)}>
          {saving ? "Saving…" : "Save and continue"}
        </button>
      </div>

      {asking &&
        createPortal(
          <div className="gen-backdrop" onClick={(ev) => ev.target === ev.currentTarget && !removing && setAsking(false)}>
            <div className="gen-modal emp-ask" role="alertdialog" aria-modal="true" aria-labelledby={`${ids}-ask`} aria-describedby={`${ids}-ask-d`}>
              <div className="emp-ask-h">
                <h3 id={`${ids}-ask`}>Reject employee onboarding</h3>
                <button type="button" className="emp-ask-x" aria-label="Close" disabled={removing} onClick={() => setAsking(false)}>
                  <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
                    <path d="m4 4 10 10M14 4 4 14" />
                  </svg>
                </button>
              </div>
              <p id={`${ids}-ask-d`}>
                Rejecting this onboarding form will cancel the self-onboarding and permanently delete this information.
                <br />
                <b>This action cannot be undone.</b>
                <br />
                The employee will be added to your &lsquo;Current&rsquo; employee list, and you&apos;ll need to manually enter all their details to get them set up for payroll.
              </p>
              {gone.error && (
                <p className="edt-msg" role="alert">
                  {gone.error}
                </p>
              )}
              <div className="emp-ask-foot">
                <button type="button" className="bbtn" autoFocus disabled={removing} onClick={() => setAsking(false)}>
                  Cancel
                </button>
                <button type="button" className="bbtn danger" disabled={removing} onClick={() => send(drop)}>
                  {removing ? "Discarding…" : "Reject and discard"}
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
