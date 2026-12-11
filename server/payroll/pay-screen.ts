/**
 * What the pay run and payslip screens show from people's own files (2026-12-11, the screens laid out as Xero's):
 * their employee group, the accounts they are paid into (masked), and the leave they build up. Pure. Family violence
 * leave is never among it.
 */
import { maskAccount, showBsb } from "./bank";
import { splitPay } from "./aba";
import { leaveSettings } from "./leave-book";
import type { AppState, Employee, LeaveTypeOn } from "./types";

/** One account a pay goes into. `amount` is a fixed one; null takes what is left. */
export interface PayInto {
  name: string;
  bsb: string;
  account: string;
  amount: number | null;
}
export interface PayPerson {
  group: string;
  /** The order they are paid in: the fixed amounts first. */
  into: PayInto[];
  leave: (LeaveTypeOn & { label: string })[];
}

const intoOf = (e: Employee): PayInto[] => {
  if (!e.bank?.account) return [];
  return [
    ...(e.rec?.banks ?? []).map((b) => ({ name: b.name, bsb: showBsb(b.bsb), account: maskAccount(b.account), amount: +b.amount || 0 })),
    { name: e.bank.name, bsb: showBsb(e.bank.bsb), account: maskAccount(e.bank.account), amount: null },
  ];
};

/** By employee id. */
export function payPeopleOf(state: AppState): Record<string, PayPerson> {
  const kinds = leaveSettings(state.settings.leaveItems);
  return Object.fromEntries(
    state.emps.map((e) => [
      e.id,
      {
        group: e.rec?.employment?.group ?? "",
        into: intoOf(e),
        leave: (e.rec?.leave?.types ?? []).flatMap((t) => {
          const kind = kinds.find((k) => k.key === t.key);
          return kind && t.key !== "fdv" ? [{ ...t, label: kind.label }] : [];
        }),
      },
    ]),
  );
}

/** A net pay over someone's accounts, as the bank file splits it (aba.ts). */
export function payInto(into: readonly PayInto[], net: number): { name: string; bsb: string; account: string; amount: number }[] {
  const main = into.find((x) => x.amount === null);
  if (!main) return [];
  const banks = into.filter((x) => x.amount !== null).map((x, i) => ({ id: String(i), text: "", name: x.name, bsb: x.bsb, account: x.account, amount: x.amount! }));
  return splitPay({ bank: { name: main.name, bsb: main.bsb, account: main.account }, rec: { banks } }, net).map(({ name, bsb, account, amount }) => ({ name, bsb, account, amount }));
}
