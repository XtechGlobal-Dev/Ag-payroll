import { keepCalendar } from "./calendars";
import { cleanInvites } from "./invite";
import { keepSeal } from "./locked-run";
import { payInputsOf } from "./pay-inputs";
import { tidyParked } from "./pay-runs";
import { runMarksOf } from "./run-marks";
import type { AppState, Bonus, Employee } from "./types";

/** Shape check for a saved pay run document (same guard the prototype used on load). */
export function isAppState(v: unknown): v is AppState {
  if (!v || typeof v !== "object") return false;
  const s = v as Partial<AppState>;
  return (
    Array.isArray(s.emps) &&
    !!s.settings &&
    typeof s.settings === "object" &&
    !!s.pane &&
    typeof s.pane === "object" &&
    (s.view === "runs" || s.view === "wizard") &&
    typeof s.step === "number"
  );
}

/** An employee as saved before allowances and bonus types existed, or by the Update page before the tabs' record (`rec`) held its answers. */
type LegacyEmployee = Employee & { bonus?: number; payee?: unknown; income?: unknown };

/**
 * Brings a saved document up to the current shape. Documents saved before the Classic port have a single
 * `bonus` amount and no allowances: the amount becomes one performance bonus (what the artifact's `exInit`
 * does) and the allowances start empty. Employees saved before step 8 get no Medicare levy exemption ("none"). The artifact also seeds sample allowances into saved copies of its
 * demo employees; that is left out here, so a company's real data is never changed. Returns the same object.
 */
export function upgradeState(s: AppState): AppState {
  for (const e of s.emps as LegacyEmployee[]) {
    if (!e.allow || typeof e.allow !== "object") e.allow = {};
    if (!Array.isArray(e.bons)) {
      const bons: Bonus[] = [];
      if (+(e.bonus ?? 0) > 0) bons.push({ t: "perf", how: "amt", amt: +(e.bonus ?? 0), pct: 5, sales: 0, thr: 0, mon: 12 });
      e.bons = bons;
    }
    delete e.bonus;
    if (e.medicare !== "full" && e.medicare !== "half") e.medicare = "none";
    // the Update page's employment type and income type now live in the record their Employment tab keeps
    if (e.payee !== undefined || e.income !== undefined) {
      if (typeof e.income === "string" && e.income && !e.rec?.employment) {
        e.rec = { ...e.rec, employment: { payee: e.payee === "contractor" ? "contractor" : "employee", income: e.income, country: "", abn: "", group: "", holiday: "", holidays: false, approveLeave: false, approveTimes: false, leaveBy: "", timesBy: "" } };
      }
      delete e.payee;
      delete e.income;
    }
  }
  // the Onboarding tab's invites: anything in the list that isn't one is dropped (the pay run screen saves the
  // whole document from the browser)
  if (s.invites !== undefined) {
    const invites = cleanInvites(s.invites);
    if (invites.length) s.invites = invites;
    else delete s.invites;
  }
  // the highest employee number ever deleted: a whole number above 0, or nothing
  const seq = seqOf(s.empSeq);
  if (seq) s.empSeq = seq;
  else delete s.empSeq;
  return s;
}

const seqOf = (v: unknown): number => (typeof v === "number" && Number.isSafeInteger(v) && v > 0 ? v : 0);

/**
 * What only the server keeps (2026-12-09, with self-onboarding): the Onboarding invites, which hold each private
 * link's hash and what the invited person sent (their TFN and bank account), every employee's bank account, and
 * the record behind their own page's tabs (`Employee.rec`: leave, notes, payslips…). Their history comes from the
 * saved document too, so a pay run tab left open can't drop lines written since.
 * The pay run screen loads and saves the whole document from the browser, so it gets the document without them
 * (`stateForBrowser`), and what it saves has them put back from the saved document (`keepServerOwned`). That
 * way a pay run tab left open can't wipe details that arrived after it loaded.
 * What the pay itself needs from `rec` goes as `Employee.pay` (2026-12-11), with no account number or note in it;
 * it is never saved. Timesheets, pay items, public holidays and pay calendars are the server's too: the browser
 * only moves a calendar's dates.
 */
export function stateForBrowser(s: AppState): AppState {
  const out: AppState = {
    ...s,
    emps: s.emps.map((e) => {
      const copy = { ...e };
      copy.pay = payInputsOf(e, s.run?.id);
      delete copy.bank;
      delete copy.rec;
      return copy;
    }),
  };
  delete out.invites;
  delete out.stp;
  delete out.books;
  delete out.sent;
  delete out.runLog;
  delete out.bizLog;
  const marks = runMarksOf(s);
  if (marks.length) out.marks = marks;
  out.settings = { ...s.settings };
  delete out.settings.org;
  delete out.settings.payFrom;
  delete out.settings.funds;
  if (s.timesheets) out.timesheets = s.timesheets.filter((t) => t.status === "approved");
  return out;
}

/** `body` came from the browser; `saved` is the document on file. Returns `body`. */
export function keepServerOwned(body: AppState, saved: AppState): AppState {
  if (saved.invites?.length) body.invites = saved.invites;
  else delete body.invites;
  if (saved.stp) body.stp = saved.stp;
  else delete body.stp;
  if (saved.books) body.books = saved.books;
  else delete body.books;
  if (saved.sent) body.sent = saved.sent;
  else delete body.sent;
  if (saved.runLog) body.runLog = saved.runLog;
  else delete body.runLog;
  if (saved.bizLog) body.bizLog = saved.bizLog;
  else delete body.bizLog;
  delete body.marks;
  const onFile = new Map(saved.emps.map((e) => [e.id, e]));
  for (const e of body.emps) {
    const was = onFile.get(e.id);
    if (was?.bank) e.bank = was.bank;
    else delete e.bank;
    if (was?.rec) e.rec = was.rec;
    else delete e.rec;
    if (was?.history) e.history = was.history;
    else delete e.history;
    delete e.pay;
    // changed on their own page or by them in the staff portal, never on the pay run screen (a sample employee put in their place keeps its own)
    if (was && was.name === e.name)
      for (const k of ["personal", "photo", "email"] as const) {
        if (was[k] !== undefined) Object.assign(e, { [k]: was[k] });
        else delete e[k];
      }
    // chosen on their own page
    if (was?.cal) e.cal = was.cal;
    else if (was) delete e.cal;
  }
  for (const k of ["items", "holidays", "groups", "leaveItems", "loadPct", "org", "funds", "payFrom"] as const) {
    if (saved.settings[k] !== undefined) body.settings = { ...body.settings, [k]: saved.settings[k] };
    else delete body.settings[k];
  }
  if (saved.timesheets?.length) body.timesheets = saved.timesheets;
  else delete body.timesheets;
  const dates = new Map((body.calendars ?? []).map((c) => [c.id, c]));
  body.calendars = saved.calendars?.map((c) => {
    const d = dates.get(c.id);
    return d ? { ...c, start: d.start, pay: d.pay } : c;
  });
  // a tab opened before the open calendar was taken off has nothing to put its dates on
  if (body.settings.cal && !saved.calendars?.some((c) => c.id === body.settings.cal)) delete body.settings.cal;
  keepCalendar(body);
  tidyParked(body);
  keepSeal(body, saved);
  // the highest deleted employee number only ever goes up: a tab opened before a Delete must not bring it down
  const seq = Math.max(seqOf(saved.empSeq), seqOf(body.empSeq));
  if (seq) body.empSeq = seq;
  else delete body.empSeq;
  return body;
}
