"use client";

import Link from "next/link";
import { startTransition, useActionState, useEffect, useId, useRef, useState } from "react";
import { PAYEE_INCOME, TAX_SCALE_TYPES, TFN_EXEMPTIONS, type PayeeType, type StpForm } from "@server/payroll";
import { updateStpAction } from "@/app/employee-actions";
import { Ico } from "@/components/employees/InvitePage";
import { ARROW_LEFT, Svg } from "@/components/employees/PersonalFields";
import { Duo } from "@/components/ui/duo-icons";
import { EMPTY_FORM, type FormState } from "@/lib/form-state";

const ATO_EMPLOYEE_OR_CONTRACTOR = "https://www.ato.gov.au/businesses-and-organisations/hiring-and-paying-your-workers/employee-or-independent-contractor";
const ATO_INCOME_TYPES = "https://www.ato.gov.au/businesses-and-organisations/hiring-and-paying-your-workers/single-touch-payroll/reporting-the-amounts-you-have-paid/income-types";
const ATO_TAX_TABLES = "https://www.ato.gov.au/tax-rates-and-codes/tax-tables-overview";

/** The employment type's two choice cards, as on the invite page. */
const CHOICES: readonly [PayeeType, string, string, "case" | "store"][] = [
  ["employee", "Employee", "Works in your business and is part of it", "case"],
  ["contractor", "Contractor", "Runs their own business", "store"],
];

/** A link to an ATO page, in a new tab, with the invite page's small arrow. */
function Out({ href, className = "", children }: { href: string; className?: string; children: React.ReactNode }) {
  return (
    <a className={`inv-link${className ? ` ${className}` : ""}`} href={href} target="_blank" rel="noreferrer">
      {children}
      <Duo name="ext" size={13} stroke={2.2} />
      <span className="sr"> (opens the ATO website in a new tab)</span>
    </a>
  );
}

const initials = (name: string) => (name.match(/[A-Za-z0-9]+/g) ?? []).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "?";

/**
 * "Update employee details" (`/o/[clientId]/employees/[employeeId]/update`): what Update opens for someone whose
 * income type or TFN is still to come. Its questions are Xero's "Update employee details for Single Touch Payroll
 * Phase 2" (user request 2026-12-10, from a capture); its look is the self-onboarding invite's (user request the
 * same day, "make its UI like the invite's": the `.inv2*` styles, with a few `.upd2*` rules of its own. Before that
 * it was one card with a narrow centred column, as in Xero: don't bring that back).
 *
 * On the page itself: the back button, the crumbs, the title and its line. Then two columns. Left: the "Employment
 * details" card (the employment type as two choice cards, the income type) and the "Tax details" card (TFN or TFN
 * exemption, the tax scale type). Right, staying in view: "What goes on their file", a summary that follows what is
 * chosen, with the scale the tax figures use today. A card at the foot of the window holds a line, Cancel and
 * "Save & continue".
 *
 * Nothing on it is switched off (user request 2026-12-10: "some things are disabled on Update, let them change
 * everything"; Contractor used to be greyed out). Real data in Xero's places (rules in
 * server/payroll/stp-details.ts): Employee or Contractor is kept on the file and changes the income types on
 * offer, but pay runs still treat everyone as an employee, and the card says so when Contractor is chosen; the
 * income type is kept on the file and used by nothing yet; the TFN box
 * never receives the TFN on file (a blank keeps it); the tax scale type is "Regular" alone, and the right card says
 * which scale the figures use. The outside links go to the ATO, not Xero Central.
 */
export function UpdateDetailsPage({
  companyId,
  form,
  backHref,
  listHref,
  fileHref,
  hasRun,
  save = updateStpAction,
}: {
  companyId: string;
  form: StpForm;
  /** Where the back button and Cancel go: the Employees list, or their own page. */
  backHref: string;
  /** The crumbs: the Employees list and the employee's own page. */
  listHref: string;
  fileHref: string;
  /** They are in an open pay run: a new TFN puts it back to draft. */
  hasRun: boolean;
  /** The form's action (a prop so a preview page can pass one without the sign-in). */
  save?: (prev: FormState, formData: FormData) => Promise<FormState>;
}) {
  const [sent, action, saving] = useActionState(save, EMPTY_FORM);
  // kept here, not read back from the answer: a refused Save leaves every choice as it was
  const [payee, setPayee] = useState<PayeeType>(form.payee);
  const [income, setIncome] = useState(form.income);
  const [tfn, setTfn] = useState("");
  const [exemption, setExemption] = useState(form.exemption);
  const [scale, setScale] = useState<string>(TAX_SCALE_TYPES[0].code);
  const ids = useId();
  const box = useRef<HTMLFormElement>(null);
  const note = useRef<HTMLDivElement>(null);
  const err = (name: string) => sent.fieldErrors?.[name]?.[0];
  const bad = (name: string) => (err(name) ? { "aria-invalid": true as const, "aria-describedby": `${ids}-${name}-e` } : {});
  const Err = ({ name }: { name: string }) =>
    err(name) ? (
      <span className="inv-err" id={`${ids}-${name}-e`}>
        {err(name)}
      </span>
    ) : null;

  // a refused Save: go to the first field that needs fixing, or to what went wrong
  useEffect(() => {
    if (sent.fieldErrors) box.current?.querySelector<HTMLElement>("[aria-invalid='true']")?.focus();
    else if (sent.error) note.current?.focus();
  }, [sent]);

  const digits = tfn.replace(/\D/g, "");
  const incomeName = PAYEE_INCOME[payee].find(([code]) => code === income)?.[1] ?? "";
  const Who = payee === "contractor" ? "Contractor" : "Employee";
  const choose = (v: PayeeType) => {
    if (v === payee) return;
    setPayee(v);
    setIncome(""); // the income types differ
  };
  const exemptionName = TFN_EXEMPTIONS.find(([code]) => code === exemption)?.[1] ?? "";
  const scaleName = TAX_SCALE_TYPES.find((t) => t.code === scale)?.label ?? "";
  /** The summary's TFN line: what was typed, else what is on file, else the exemption. */
  const tfnLine = digits ? (digits.length === 9 ? `••• ••• ${digits.slice(-3)} (new)` : "Not complete yet") : form.tfnMask ? `${form.tfnMask} (on file)` : exemptionName;
  const wrong = Object.keys(sent.fieldErrors ?? {}).length;
  const ready = !!(income && scale && (digits || form.tfnMask || exemption));
  /** The summary's lines: picture, name, value, and the words while there is no value. */
  const rows: readonly [Parameters<typeof Ico>[0]["name"], string, string, string][] = [
    [payee === "contractor" ? "store" : "case", "Employment type", Who, ""],
    ["fund", "Income type", incomeName, "Not chosen yet"],
    ["id", form.tfnMask || digits || !exemptionName ? "Tax File Number" : "TFN exemption", tfnLine, "Not given yet"],
    ["percent", "Tax scale type", scaleName, "Not chosen yet"],
  ];

  return (
    <div className="inv2 upd2" aria-busy={saving}>
      <header className="inv2-head">
        <Link href={backHref} className="edt-back" aria-label={backHref === fileHref ? `Back to ${form.name}` : "Back to Employees"}>
          <Svg d={ARROW_LEFT} size={18} />
        </Link>
        <div className="edt-top-text">
          <nav className="edt-crumbs" aria-label="Breadcrumb">
            <Link href={listHref}>Employees</Link>
            <span aria-hidden="true">›</span>
            <Link href={fileHref}>{form.name}</Link>
          </nav>
          <h2>Update employee details</h2>
          <p className="inv-lead">{form.name}&apos;s employment and tax details for Single Touch Payroll Phase 2.</p>
        </div>
      </header>

      {/* sent from here, not as the form's action: that would clear the form after every Save */}
      <form
        ref={box}
        className="inv2-form"
        noValidate
        onSubmit={(ev) => {
          ev.preventDefault();
          if (saving) return;
          const data = new FormData(ev.currentTarget);
          startTransition(() => action(data));
        }}
      >
        <input type="hidden" name="companyId" value={companyId} />
        <input type="hidden" name="id" value={form.id} />
        <div className="inv2-cols">
          <div className="inv2-main">
            {sent.error && (
              <div ref={note} className="inv-note bad" role="alert" tabIndex={-1}>
                <Duo name="alert" size={19} />
                <p>{sent.error}</p>
              </div>
            )}

            <section className="edt-card inv2-card" aria-labelledby={`${ids}-s1`}>
              <div className="inv2-card-h">
                <span className="inv2-tile">
                  <Ico name={payee === "contractor" ? "store" : "case"} size={20} />
                </span>
                <div className="inv2-card-t">
                  <h3 id={`${ids}-s1`}>Employment details</h3>
                  <p>How they work for you and what their pay is reported as.</p>
                </div>
                <Out href={ATO_EMPLOYEE_OR_CONTRACTOR} className="inv2-ext">
                  Check if your payee is an employee or contractor
                </Out>
              </div>

              <fieldset className="inv-set">
                <legend>Employment type</legend>
                <div className="inv2-choices" {...bad("payee")}>
                  {CHOICES.map(([value, label, line, icon]) => (
                    <label key={value} className="inv2-choice">
                      <input type="radio" name="payee" value={value} checked={payee === value} onChange={() => choose(value)} />
                      <span className="inv2-choice-ic">
                        <Ico name={icon} size={19} />
                      </span>
                      <span className="inv2-choice-t">
                        <b>{label}</b>
                        <small>{line}</small>
                      </span>
                      <span className="inv2-mark">
                        <Ico name="tick" size={14} stroke={2.6} />
                      </span>
                    </label>
                  ))}
                </div>
                <Err name="payee" />
                {payee === "contractor" && (
                  <span className="inv-hint upd2-under" role="status">
                    Contractors are left out of pay runs: Payroll has no contractor payments yet.{hasRun && " They are in the pay run now, so take them out of it there first."}
                  </span>
                )}
              </fieldset>

              <div className="inv-field inv2-income">
                <div className="edt-lab">
                  <label htmlFor={`${ids}-income`}>Income type</label>
                </div>
                <select id={`${ids}-income`} name="income" className={`inv-input inv-select${err("income") ? " invalid" : ""}${income ? "" : " blank"}`} value={income} onChange={(e) => setIncome(e.target.value)} {...bad("income")}>
                  <option value="">Select income type</option>
                  {PAYEE_INCOME[payee].map(([code, label]) => (
                    <option key={code} value={code}>
                      {label}
                    </option>
                  ))}
                </select>
                <Err name="income" />
                <span className="inv-hint">
                  The income type reported to the ATO for them through Single Touch Payroll. It is kept on their file: Payroll doesn&apos;t report to the ATO yet. <Out href={ATO_INCOME_TYPES}>Learn about income types</Out>
                </span>
              </div>
            </section>

            <section className="edt-card inv2-card" aria-labelledby={`${ids}-s2`}>
              <div className="inv2-card-h">
                <span className="inv2-tile teal">
                  <Ico name="tax" size={20} />
                </span>
                <div className="inv2-card-t">
                  <h3 id={`${ids}-s2`}>Tax details</h3>
                  <p>Their Tax File Number, or why there isn&apos;t one, and their tax scale.</p>
                </div>
              </div>

              <div className="upd2-tfn">
                <div className="inv-field">
                  <div className="edt-lab">
                    <label htmlFor={`${ids}-tfn`}>Tax File Number (TFN)</label>
                  </div>
                  <input
                    id={`${ids}-tfn`}
                    name="tfn"
                    className={`inv-input num${err("tfn") ? " invalid" : ""}`}
                    inputMode="numeric"
                    autoComplete="off"
                    maxLength={11}
                    placeholder={form.tfnMask || "000 000 000"}
                    value={tfn}
                    onChange={(e) => setTfn(e.target.value)}
                    {...bad("tfn")}
                  />
                  <Err name="tfn" />
                </div>
                <span className="upd2-or" aria-hidden="true">
                  OR
                </span>
                <div className="inv-field">
                  <div className="edt-lab">
                    <label htmlFor={`${ids}-ex`}>TFN exemption</label>
                  </div>
                  <select id={`${ids}-ex`} name="exemption" className={`inv-input inv-select${err("exemption") ? " invalid" : ""}${exemption ? "" : " blank"}`} value={exemption} onChange={(e) => setExemption(e.target.value)} {...bad("exemption")}>
                    <option value="">Select type</option>
                    {TFN_EXEMPTIONS.map(([code, label]) => (
                      <option key={code} value={code}>
                        {label}
                      </option>
                    ))}
                  </select>
                  <Err name="exemption" />
                </div>
              </div>
              <span className="inv-hint upd2-under">
                {form.tfnMask ? `Their TFN is on file (${form.tfnMask}). Leave the box empty to keep it.` : "Give their TFN, or choose why there isn't one."}
                {hasRun && " They are in the open pay run: a new TFN puts it back to draft."}
              </span>

              <div className="inv-field inv2-income">
                <div className="edt-lab">
                  <label htmlFor={`${ids}-scale`}>Tax scale type</label>
                </div>
                <select id={`${ids}-scale`} name="scale" className={`inv-input inv-select${err("scale") ? " invalid" : ""}${scale ? "" : " blank"}`} value={scale} onChange={(e) => setScale(e.target.value)} {...bad("scale")}>
                  <option value="">Select type</option>
                  {TAX_SCALE_TYPES.map((t) => (
                    <option key={t.code} value={t.code}>
                      {t.label}
                    </option>
                  ))}
                </select>
                <Err name="scale" />
                <span className="inv-hint">
                  The tax scale sets how much PAYG is withheld each pay. Payroll withholds on the regular scales only. <Out href={ATO_TAX_TABLES}>Learn about tax scales</Out>
                </span>
              </div>
            </section>
          </div>

          <aside className="edt-card inv2-how" aria-labelledby={`${ids}-how`}>
            <h3 id={`${ids}-how`}>What goes on their file</h3>
            <p>Save &amp; continue keeps these with {form.name}&apos;s other details. You can change them again from their Taxes tab.</p>

            {/* the file as it will be; it follows what is chosen */}
            <div className="inv2-frame">
              <div className="inv2-prev">
                <div className="upd2-who g0">
                  <span className="inv2-prev-av" aria-hidden="true">
                    {initials(form.name)}
                  </span>
                  <span>
                    <b>{form.name}</b>
                    <small>{Who}</small>
                  </span>
                </div>
                <ul>
                  {rows.map(([icon, label, value, none]) => (
                    <li key={icon}>
                      <span className="inv2-prev-ic">
                        <Ico name={icon} size={16} />
                      </span>
                      <span>
                        <small>{label}</small>
                        <b className={value ? undefined : "upd2-none"}>{value || none}</b>
                      </span>
                    </li>
                  ))}
                </ul>
                <div className="inv2-prev-ask upd2-scale">
                  <span>
                    <small>Tax scale Payroll uses today</small>
                    <b>{form.scale}</b>
                    {form.scaleWhy && <span>{form.scaleWhy.replace(/\.$/, "")}.</span>}
                    <span>
                      Worked out from their TFN declaration in the pay run.
                      {form.special ? ` They answered "${form.special}" when onboarding; that schedule isn't used yet.` : ""}
                    </span>
                  </span>
                </div>
              </div>
            </div>
            <p className="inv2-live">
              <Ico name="eye" size={15} />
              Updates as you choose
            </p>
          </aside>
        </div>

        <div className="edt-card inv2-foot">
          <p role="status">{wrong ? `Fix the ${wrong === 1 ? "field" : `${wrong} fields`} marked in red` : ready ? `Ready to save ${form.name}'s details` : "Choose an income type, and give a TFN or an exemption"}</p>
          <Link href={backHref} className="bbtn">
            Cancel
          </Link>
          <button type="submit" className="bbtn primary" disabled={saving} aria-disabled={saving}>
            {saving ? "Saving…" : "Save & continue"}
          </button>
        </div>
      </form>
    </div>
  );
}
