"use client";

import { useState } from "react";
import type { RunEvent } from "@server/payroll";
import { Dialog, Problem, useOp, type RunOp } from "@/components/employees/tabs/kit";
import { Duo } from "@/components/ui/duo-icons";
import { whenText } from "./parts";

const FIRST = 5;

/** What was done with a pay run, newest first, and notes about it (rules in server/payroll/run-log.ts). */
export function RunHistory({ runId, events, run, say }: { runId: string; events: readonly RunEvent[]; /** For people who may edit. */ run?: RunOp; say: (msg: string) => void }) {
  const [all, setAll] = useState(false);
  const [writing, setWriting] = useState(false);
  const [text, setText] = useState("");
  const op = useOp(run ?? (async () => ({})), say);
  const close = () => (op.clear(), setWriting(false));
  return (
    <section className="edt-card prx-history" aria-labelledby="rh-title">
      <header>
        <h3 id="rh-title">
          <Duo name="history" size={18} line />
          History and notes
        </h3>
        {run && (
          <button type="button" className="bbtn" onClick={() => setWriting(true)}>
            <Duo name="plus" size={15} stroke={2.2} />
            Add note
          </button>
        )}
      </header>
      {events.length ? (
        <ul>
          {(all ? events : events.slice(0, FIRST)).map((h, i) => (
            <li key={i}>
              <b>{h.what}</b>
              {h.text && <p>{h.text}</p>}
              <small>
                {whenText(h.at)}, {h.by}
              </small>
            </li>
          ))}
        </ul>
      ) : (
        <p className="prx-none">Nothing recorded yet. What is done with this pay run from now on is listed here.</p>
      )}
      {events.length > FIRST && (
        <button type="button" className="inv-link prx-more" onClick={() => setAll(!all)}>
          {all ? "Show less" : `Show all ${events.length}`}
        </button>
      )}
      {writing && (
        <Dialog
          title="Add note"
          busy={op.busy}
          onClose={close}
          foot={
            <>
              <button type="button" className="bbtn" disabled={op.busy} onClick={close}>
                Cancel
              </button>
              <button type="button" className="bbtn primary" disabled={op.busy || !text.trim()} onClick={() => op.send("note", { run: runId, text }, () => (setText(""), setWriting(false)))}>
                {op.busy ? "Saving…" : "Add note"}
              </button>
            </>
          }
        >
          <div className="et-form">
            <Problem error={op.error} />
            <div className="inv-field">
              <div className="edt-lab">
                <label htmlFor="rh-note">Note</label>
              </div>
              <textarea id="rh-note" className="inv-input prx-note" maxLength={300} rows={4} value={text} onChange={(ev) => setText(ev.target.value)} />
              <span className="inv-hint">Up to 300 characters. It can&apos;t be changed or removed later.</span>
            </div>
          </div>
        </Dialog>
      )}
    </section>
  );
}
