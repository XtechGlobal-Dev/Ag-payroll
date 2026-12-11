/** What can be sent out of a confirmed pay run: the bank file that pays it, and everyone's payslip by email. Pure. */
import { bankPlanOf, type BankPlan } from "./aba";
import { maskAccount, showBsb } from "./bank";
import type { RunFile } from "./pay-runs";
import type { AppState, RunSent } from "./types";

/** A pay run's page: what there is to send, with no account number in it. */
export interface RunSendView {
  bank: {
    /** "CBA 062-000 ••••123", or "" when Payroll settings has no account to pay from. */
    from: string;
    total: number;
    payments: number;
    people: number;
    out: BankPlan["out"];
    made: { on: string; by: string } | null;
  };
  mail: { on: boolean; people: { id: string; name: string; /** They have an email address. */ ok: boolean; /** The day it was last emailed, or "". */ sent: string }[] };
}

export function runSendOf(state: AppState, file: RunFile, business: string, mailOn: boolean): RunSendView {
  const from = state.settings.payFrom;
  const plan = bankPlanOf(state, file.pays, from, business);
  const sent = state.sent?.[file.row.id];
  return {
    bank: {
      from: from ? `${from.bank} ${showBsb(from.bsb)} ${maskAccount(from.account)}` : "",
      total: plan.total,
      payments: plan.payments.length,
      people: new Set(plan.payments.map((p) => p.id)).size,
      out: plan.out,
      made: sent?.bank ?? null,
    },
    mail: { on: mailOn, people: file.pays.map((p) => ({ id: p.id, name: p.name, ok: !!state.emps.find((e) => e.id === p.id)?.email?.trim(), sent: sent?.mail?.[p.id] ?? "" })) },
  };
}

/** Keeps what was sent out of a run. */
export function markSent(state: AppState, run: string, part: RunSent): void {
  const was = state.sent?.[run];
  state.sent = { ...state.sent, [run]: { ...was, ...part, ...(part.mail ? { mail: { ...was?.mail, ...part.mail } } : {}) } };
}
