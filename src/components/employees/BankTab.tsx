"use client";

import { useState } from "react";
import { BANKS_MAX, bankOfBsb, type BankRow } from "@server/payroll";
import { Tile } from "@/components/employees/PersonalFields";
import { Duo } from "@/components/ui/duo-icons";
import { Ask, CardHead, Problem, SaveBar, Text, useForm, useOp, type TabProps } from "@/components/employees/tabs/kit";

type Row = { key: string; id: string; text: string; name: string; bsb: string; account: string; amount: string; masked: string };
const blank = (key: string): Row => ({ key, id: "", text: "", name: "", bsb: "", account: "", amount: "", masked: "" });
const rowOf = (b: BankRow): Row => ({ key: b.id, id: b.id, text: b.text, name: b.name, bsb: b.bsb, account: "", amount: b.amount ? String(b.amount) : "", masked: b.account });

/** "062000" → "062-000", as it is typed. */
const bsbText = (v: string): string => {
  const d = v.replace(/\D/g, "").slice(0, 6);
  return d.length > 3 ? `${d.slice(0, 3)}-${d.slice(3)}` : d;
};

/**
 * Bank accounts (as Xero's; before 2026-12-10 one account): the primary account and up to three more. With more
 * than one, each extra takes a fixed amount of every pay and the primary gets the balance. An account number is
 * never sent to the browser whole, only its last three digits, so an empty box keeps the number on file. Payroll
 * only keeps the accounts: it makes no payments.
 */
export function BankTab({ file, run, canEdit, say, onDirty, history }: TabProps) {
  const form = useForm({ rows: file.tabs.banks.length ? file.tabs.banks.map(rowOf) : [blank("main")] }, onDirty);
  const { rows } = form.value;
  const op = useOp(run, say);
  const [n, setN] = useState(1);
  const [asking, setAsking] = useState(false);
  const set = (i: number, part: Partial<Row>) => form.set({ rows: rows.map((r, j) => (j === i ? { ...r, ...part } : r)) });
  const left = BANKS_MAX - rows.length;

  return (
    <>
      <div className="edt-card" ref={op.root} aria-busy={op.busy}>
        <CardHead title="Bank accounts" dirty={canEdit ? form.dirty : undefined} />
        <Problem error={op.error} />
        <fieldset className="et-banks" disabled={!canEdit}>
          <legend className="sr">Bank accounts</legend>
          {rows.map((r, i) => {
            const bank = bankOfBsb(r.bsb);
            return (
              <section key={r.key} className="et-bank">
                <div className="et-bank-h">
                  <h4 className="edt-h4">
                    <Tile icon="bank" tone={i === 0 ? "blue" : "violet"} />
                    {i === 0 ? "Primary bank account" : `Bank account ${i + 1}`}
                  </h4>
                  {i > 0 && canEdit && (
                    <button type="button" className="et-remove" onClick={() => (form.set({ rows: rows.filter((_, j) => j !== i) }), op.clear())}>
                      Remove
                    </button>
                  )}
                  {bank && <span>{bank}</span>}
                </div>
                <div className={`et-bank-fields${rows.length > 1 ? " split" : ""}`}>
                  <Text label="Statement text" optional value={r.text} onChange={(text) => set(i, { text })} placeholder="e.g. Pay cheque" maxLength={18} />
                  <Text label="Account name" value={r.name} onChange={(name) => set(i, { name })} maxLength={60} error={op.errors[`name_${i}`]} />
                  <Text label="BSB number" value={r.bsb} onChange={(v) => set(i, { bsb: bsbText(v) })} inputMode="numeric" placeholder="000-000" error={op.errors[`bsb_${i}`]} />
                  <Text label="Account number" value={r.account} onChange={(v) => set(i, { account: v.replace(/[^\d\s-]/g, "") })} inputMode="numeric" maxLength={12} placeholder={r.masked || "000000000"} error={op.errors[`account_${i}`]} hint={r.masked && canEdit ? "Leave empty to keep it" : undefined} />
                  {rows.length > 1 &&
                    (i === 0 ? (
                      <div className="inv-field">
                        <div className="edt-lab">
                          <label>Dollar amount</label>
                        </div>
                        <span className="et-balance">Balance</span>
                      </div>
                    ) : (
                      <Text label="Dollar amount" unit="$" value={r.amount} onChange={(amount) => set(i, { amount })} inputMode="decimal" placeholder="0.00" error={op.errors[`amount_${i}`]} />
                    ))}
                </div>
              </section>
            );
          })}
          {canEdit && left > 0 && (
            <button type="button" className="et-add" onClick={() => (form.set({ rows: [...rows, blank(`new${n}`)] }), setN(n + 1))}>
              <Duo name="plus" size={16} stroke={2.2} />
              Add another bank account <small>({left} remaining)</small>
            </button>
          )}
        </fieldset>
        <p className="et-foot">Payroll keeps these accounts on file. It doesn&apos;t send payments: pay their net pay from your own bank.</p>
      </div>

      {history}

      {canEdit && (
        <SaveBar
          busy={op.busy}
          dirty={form.dirty}
          onCancel={() => (form.reset(), op.clear())}
          onSave={() => op.send("banks", { accounts: rows }, form.saved)}
          left={
            file.tabs.banks.length ? (
              <button type="button" className="bbtn danger" disabled={op.busy} onClick={() => setAsking(true)}>
                Remove all
              </button>
            ) : undefined
          }
        />
      )}
      {asking && (
        <Ask
          title={`Remove ${file.entry.name}'s bank accounts?`}
          text="They come off their file. You can add one again at any time."
          yes={op.busy ? "Removing…" : "Remove"}
          busy={op.busy}
          error={op.error}
          onYes={() => op.send("banks", { accounts: [] }, () => setAsking(false))}
          onClose={() => setAsking(false)}
        />
      )}
    </>
  );
}
