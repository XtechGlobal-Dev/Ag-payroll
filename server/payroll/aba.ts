/**
 * The bank file that pays a confirmed pay run's wages (2026-12-11, from Xero's "Download ABA"). Pure. It is the
 * Australian banks' direct entry file (an "ABA" file; AusPayNet's BECS Procedures, which set every place below): a
 * line of 120 characters for the business, one for each payment, and one with the totals. Payroll moves no money:
 * the file is uploaded to the business's own bank.
 *
 * It holds whole account numbers, so it is made on the server, for people who may edit the business only.
 */
import { showBsb } from "./bank";
import { r2 } from "./format";
import type { AppState, Employee, PayFrom } from "./types";

/** What a bank takes in a file's words: letters, figures and a few marks. Anything else becomes a space. */
const plain = (v: string): string =>
  v
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[‘’]/g, "'")
    .replace(/[^A-Za-z0-9 &'()*+,\-./:;=?@]/g, " ")
    .replace(/ +/g, " ")
    .trim();
const left = (v: string, n: number): string => plain(v).slice(0, n).trimEnd().padEnd(n);
const right = (v: string, n: number): string => v.slice(0, n).padStart(n);
const zeros = (v: number, n: number): string => String(v).padStart(n, "0");
const cents = (v: number): number => Math.round(v * 100);

/** The codes of a payment into an account, as pay, and of money taken out of one. */
const PAY = "53";
const DEBIT = "13";
/** The most an account number, and one payment, has room for. */
const ACCOUNT_MAX = 9;
const AMOUNT_MAX = 99_999_999.99;

export interface BankPayment {
  id: string;
  name: string;
  /** The name their account is in. */
  title: string;
  bsb: string;
  account: string;
  amount: number;
  /** What they see on their statement. */
  text: string;
}
export interface BankPlan {
  payments: BankPayment[];
  total: number;
  /** People who aren't in it, and why. */
  out: { id: string; name: string; amount: number; why: string }[];
}

/** A pay over someone's accounts: the fixed amounts in the others first, and the rest in their main one. */
export function splitPay(e: Pick<Employee, "bank" | "rec">, net: number): { bsb: string; account: string; name: string; text: string; amount: number }[] {
  const main = e.bank;
  if (!main?.account || !(net > 0)) return [];
  const out: ReturnType<typeof splitPay> = [];
  let rest = r2(net);
  for (const b of e.rec?.banks ?? []) {
    const amount = Math.min(r2(+b.amount || 0), rest);
    if (!(amount > 0)) continue;
    out.push({ bsb: b.bsb, account: b.account, name: b.name, text: b.text, amount });
    rest = r2(rest - amount);
  }
  if (rest > 0) out.push({ bsb: main.bsb, account: main.account, name: main.name, text: e.rec?.bankText ?? "", amount: rest });
  return out;
}

/** Who a pay run's file pays, from its payslips and the accounts on file now. */
export function bankPlanOf(state: AppState, pays: readonly { id: string; name: string; slip: { net: number } }[], from: Pick<PayFrom, "text"> | undefined, business: string): BankPlan {
  const plan: BankPlan = { payments: [], total: 0, out: [] };
  for (const p of pays) {
    const net = p.slip.net;
    if (!(net > 0)) continue;
    const e = state.emps.find((x) => x.id === p.id);
    const parts = e ? splitPay(e, net) : [];
    const why = !parts.length ? "No bank account on file" : parts.some((x) => x.account.length > ACCOUNT_MAX) ? "Their account number is too long for a bank file" : parts.some((x) => x.amount > AMOUNT_MAX) ? "Too much for one payment" : "";
    if (why) {
      plan.out.push({ id: p.id, name: p.name, amount: net, why });
      continue;
    }
    for (const x of parts) {
      plan.payments.push({ id: p.id, name: p.name, title: x.name, bsb: x.bsb, account: x.account, amount: x.amount, text: x.text || from?.text || business });
      plan.total = r2(plan.total + x.amount);
    }
  }
  return plan;
}

/** The file's text. `pay` is the day the money should arrive, yyyy-mm-dd. */
export function abaFile(from: PayFrom, business: string, pay: string, payments: readonly BankPayment[]): string {
  const bsb = showBsb(from.bsb);
  const account = right(from.account, ACCOUNT_MAX);
  const remitter = left(business, 16);
  const detail = (to: { bsb: string; account: string; title: string; text: string }, code: string, amount: number) =>
    ["1", showBsb(to.bsb), right(to.account, ACCOUNT_MAX), " ", code, zeros(cents(amount), 10), left(to.title, 32), left(to.text, 18), bsb, account, remitter, zeros(0, 8)].join("");
  const total = r2(payments.reduce((n, p) => n + p.amount, 0));
  const lines = [
    ["0", " ".repeat(17), "01", left(from.bank.toUpperCase(), 3), " ".repeat(7), left(from.name, 26), zeros(+from.userId || 0, 6), left("PAYROLL", 12), pay.slice(8, 10), pay.slice(5, 7), pay.slice(2, 4), " ".repeat(40)].join(""),
    ...payments.map((p) => detail(p, PAY, p.amount)),
    ...(from.balance ? [detail({ bsb: from.bsb, account: from.account, title: from.name, text: "PAYROLL" }, DEBIT, total)] : []),
  ];
  const debit = from.balance ? total : 0;
  lines.push(["7", "999-999", " ".repeat(12), zeros(cents(r2(total - debit)), 10), zeros(cents(total), 10), zeros(cents(debit), 10), " ".repeat(24), zeros(lines.length - 1, 6), " ".repeat(40)].join(""));
  return lines.join("\r\n") + "\r\n";
}

/** The file's name: "Wages 17 Dec 2026.aba" reads best, but banks like plain ones. */
export const abaName = (pay: string): string => `wages-${pay}.aba`;
