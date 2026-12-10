"use client";

import Link from "next/link";
import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { createEmployeeAction } from "@/app/employee-actions";
import { ARROW_LEFT, PersonalFields, Svg } from "@/components/employees/PersonalFields";
import { EMPTY_FORM, type FormState } from "@/lib/form-state";

/**
 * "New employee" (`/o/[clientId]/employees/new`, user request 2026-12-09 from a reference image): where "Add
 * manually" goes. One "Personal details" card, the same form as an employee's own page (`PersonalFields`) with no
 * photo yet and the address folded under "Enter address manually", then Cancel and Save. Save puts the person on
 * file and opens their own page on Employment, where their pay, TFN and super fund are set (`createEmployeeAction`).
 *
 * Until 2026-12-10 this form was also an invite's "Review"; that is its own read-only page now (`InviteReviewPage`).
 */
export function NewEmployeePage({
  companyId,
  today,
  listHref,
  hasRun,
  save = createEmployeeAction,
}: {
  companyId: string;
  /** yyyy-mm-dd, from the server. */
  today: string;
  listHref: string;
  /** A pay run is open: the new employee joins it and it goes back to draft. */
  hasRun: boolean;
  /** The form's action (a prop so a preview page can pass one without the sign-in). */
  save?: (prev: FormState, formData: FormData) => Promise<FormState>;
}) {
  const [sent, action, saving] = useActionState(save, EMPTY_FORM);
  const [dob, setDob] = useState("");
  const [first, setFirst] = useState("");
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

  return (
    <div className="edt" aria-busy={saving}>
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
        {/* the page's head is the card's own first row, so the title doesn't float alone on the page */}
        <header className="edt-top">
          <Link href={listHref} className="edt-back" aria-label="Back to employees">
            <Svg d={ARROW_LEFT} size={18} />
          </Link>
          <div className="edt-top-text">
            <nav className="edt-crumbs" aria-label="Breadcrumb">
              <Link href={listHref.split("?")[0]}>Employees</Link>
            </nav>
            <h2>New employee</h2>
          </div>
        </header>
        <h3 className="edt-card-h">Personal details</h3>
        {sent.error && (
          <p className="edt-msg" role="alert">
            {sent.error}
          </p>
        )}

        <PersonalFields state={sent} today={today} dob={dob} onDob={setDob} firstName={first} canEdit foldAddress say={say} />

        <div className="edt-actions">
          <span className="edt-note">{hasRun && "A pay run is open: they join it, and it goes back to draft."}</span>
          <Link href={listHref} className="bbtn">
            Cancel
          </Link>
          <button type="submit" className="bbtn primary" disabled={saving} aria-disabled={saving}>
            {saving ? "Saving…" : "Save"}
          </button>
        </div>
      </form>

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
