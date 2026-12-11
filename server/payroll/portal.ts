/**
 * The staff portal (2026-12-11, from Xero Me): what an employee sees of their own pay, and what they may change.
 * Pure. They sign in with their own link and password (server/onboard/staff.ts); every change names the employee
 * from that sign-in, never from what the page sent. They send leave and timesheets in for approval, and keep their
 * contact details; pay, tax, super and bank details are the firm's to change.
 */
import { applyTab, employmentOf, employeeTabsOf, type BankRow, type TabContext } from "./employee-tabs";
import { dayHours, leaveDatesText, leaveLabel } from "./leave-book";
import { logBiz, sheetItem, sheetWhat } from "./history";
import { leavePersonOf, type LeavePerson } from "./leave-page";
import { fyStartOf } from "./overview";
import { payslipsOf } from "./payslips";
import { checkPersonal, logChange, personalChanges, personalFormOf, updatePersonalInState } from "./profile";
import { nameParts } from "./roster";
import { applySheet, sheetDays, sheetFileOf, sheetHours, sheetStage, sheetsPageOf, type SheetFile, type SheetPerson, type SheetRow } from "./timesheets";
import type { AppState, Employee, Payslip, PortalAccess } from "./types";

/** Gives someone a way in, or a new one: whatever link, password and sign-in they had stops working. */
export function invitePortal(e: Employee, keyHash: string, ctx: Pick<TabContext, "today" | "who" | "now">): void {
  const again = !!e.rec?.portal;
  const portal: PortalAccess = { keyHash, on: ctx.today, by: ctx.who };
  e.rec = { ...e.rec, portal };
  logChange(e, ctx.today, ctx.who, again ? "New staff portal link made" : "Invited to the staff portal", { at: ctx.now, tab: "employment" });
}
export function removePortal(e: Employee, ctx: Pick<TabContext, "today" | "who" | "now">): boolean {
  if (!e.rec?.portal) return false;
  const { portal: _gone, ...rest } = e.rec;
  e.rec = rest;
  logChange(e, ctx.today, ctx.who, "Staff portal access removed", { at: ctx.now, tab: "employment" });
  return true;
}

/** Their job is over: they can still see their payslips, and send nothing in. */
export const portalShut = (e: Employee): boolean => !!e.rec?.ended || e.inc === false;

/** Something waiting for an approver. */
export interface PortalApproval {
  kind: "leave" | "times";
  id: string;
  emp: string;
  name: string;
  photo: string;
  /** "Annual leave", or "Timesheet". */
  what: string;
  dates: string;
  hours: number;
  note: string;
  /** A timesheet's hours a day. */
  days: { date: string; hours: number }[];
}

const photoOf = (e: Employee): string => (typeof e.photo === "string" ? e.photo : "");
const can = (e: Employee, kind: PortalApproval["kind"]): boolean => !portalShut(e) && (kind === "leave" ? employmentOf(e).approveLeave : employmentOf(e).approveTimes);

/**
 * What waits for this approver: other people's leave and timesheets, unless those go to someone else (their default
 * approver). Family violence leave is never shown to a workmate; the firm answers it.
 */
export function approvalsFor(state: AppState, e: Employee): PortalApproval[] {
  const out: PortalApproval[] = [];
  for (const x of state.emps) {
    if (x.id === e.id) continue;
    const to = employmentOf(x);
    const whose = { emp: x.id, name: x.name || "Unnamed employee", photo: photoOf(x) };
    if (can(e, "leave") && (!to.leaveBy || to.leaveBy === e.name))
      for (const r of leavePersonOf(state, x).leave.requests)
        if (r.status === "requested" && r.key !== "fdv") out.push({ kind: "leave", id: r.id, ...whose, what: `${leaveLabel(r)}${r.kind === "cash" ? ", cashed out" : ""}`, dates: leaveDatesText(r.start, r.end), hours: r.total, note: r.desc, days: [] });
    if (can(e, "times") && (!to.timesBy || to.timesBy === e.name))
      for (const t of state.timesheets ?? [])
        if (t.emp === x.id && sheetStage(t, x) === "pending") out.push({ kind: "times", id: t.id, ...whose, what: "Timesheet", dates: leaveDatesText(t.start, t.end), hours: sheetHours(t), note: "", days: sheetDays(t.start, t.end).map((date, i) => ({ date, hours: t.lines.reduce((s, l) => s + (l.hours[i] ?? 0), 0) })) });
  }
  return out;
}

/** The employee's own page. Only their own record, with the bank account masked and no TFN. */
export interface PortalPage {
  id: string;
  name: string;
  first: string;
  title: string;
  photo: string;
  shut: boolean;
  /** 1 July of this tax year. */
  from: string;
  slips: Payslip[];
  leave: LeavePerson;
  /** Their usual day, in hours. */
  day: number;
  sheets: SheetRow[];
  sheetPerson: SheetPerson;
  /** The timesheet that is open. */
  sheet: SheetFile | null;
  form: Record<string, string>;
  banks: BankRow[];
  supers: { name: string; member: string }[];
  approver: boolean;
  approvals: PortalApproval[];
}

export function portalPageOf(state: AppState, e: Employee, today: string, sheet = ""): PortalPage {
  const tabs = employeeTabsOf(state, e);
  const all = sheetsPageOf(state, today);
  const file = sheet ? sheetFileOf(state, sheet) : null;
  return {
    id: e.id,
    name: e.name || "Unnamed employee",
    first: nameParts(e).first,
    title: e.title,
    photo: photoOf(e),
    shut: portalShut(e),
    from: fyStartOf(today),
    // without what only the firm's reports and ledger use
    slips: payslipsOf(state, e).map(({ stp: _stp, taxable: _taxable, ote: _ote, final: _final, ...s }) => ({ ...s, lines: s.lines.map(({ account: _account, ...l }) => l) })),
    leave: leavePersonOf(state, e),
    day: dayHours({ type: e.type, hpw: e.hpw }),
    sheets: all.rows.filter((r) => r.emp === e.id),
    sheetPerson: all.people.find((p) => p.id === e.id)!,
    sheet: file?.emp === e.id ? file : null,
    form: Object.fromEntries(PORTAL_FIELDS.map((k) => [k, personalFormOf(e)[k] ?? ""])),
    banks: tabs.banks,
    supers: tabs.supers.map(({ name, member }) => ({ name, member })),
    approver: can(e, "leave") || can(e, "times"),
    approvals: approvalsFor(state, e),
  };
}

/* ---------- changes ---------- */

/** What they keep up to date themselves. */
export const PORTAL_FIELDS = ["addr1", "addr2", "suburb", "state", "postcode", "mobile", "phone", "ename", "erel", "ephone", "eemail"] as const;

export type PortalResult = { ok: true; notice: string; id?: string } | { ok: false; error?: string; fieldErrors?: Record<string, string[]> };
type Data = Record<string, unknown>;
const no = (error: string): PortalResult => ({ ok: false, error });

/** Makes one change the signed-in employee asked for. Nothing in `data` is trusted, least of all whose it is. */
export function applyPortal(state: AppState, id: string, op: string, data: unknown, at: Omit<TabContext, "who">): PortalResult {
  const e = state.emps.find((x) => x.id === id);
  if (!e) return no("Your details aren't on file any more. Ask your employer.");
  const d: Data = data && typeof data === "object" ? (data as Data) : {};
  const ctx: TabContext = { ...at, who: e.name || "Employee" };
  if (op === "details") return saveDetails(state, e, d, ctx);
  if (portalShut(e)) return no("You can see your payslips here, but not send anything in. Ask your employer if that's wrong.");
  switch (op) {
    case "leave-request": {
      const old = d.id ? e.rec?.leave?.requests.find((r) => r.id === d.id) : undefined;
      if (d.id && (!old || old.status !== "requested")) return no("That request has been answered already. Reload the page.");
      const done = applyTab(state, e.id, "leave-request", { ...d, kind: "leave", review: true }, ctx);
      return done.ok ? { ok: true, notice: old ? "Your request is saved." : "Your request is sent." } : done;
    }
    case "leave-cancel": {
      const book = e.rec?.leave;
      const r = book?.requests.find((x) => x.id === d.id);
      if (!book || !r || r.status !== "requested") return no("That request has been answered already. Reload the page.");
      e.rec = { ...e.rec, leave: { ...book, requests: book.requests.filter((x) => x !== r) } };
      logChange(e, ctx.today, ctx.who, `Leave request, ${leaveLabel(leavePersonOf(state, e).leave.kinds.find((k) => k.key === r.key) ?? r)}`, { at: ctx.now, tab: "leave", lines: [`Cancelled – ${leaveDatesText(r.start, r.end)}, ${r.total} hours`] });
      return { ok: true, notice: "Your request is cancelled." };
    }
    case "create": {
      const done = sheetChange(state, "create", { emp: e.id, start: d.start }, ctx);
      return done.ok ? { ok: true, notice: "Your timesheet is ready. Enter your hours.", id: done.id } : done.error.includes("already has") ? no("You already have a timesheet for that pay period.") : done;
    }
    case "save":
    case "submit":
    case "draft":
    case "delete": {
      const t = state.timesheets?.find((x) => x.id === d.id && x.emp === e.id);
      if (!t) return no("That timesheet is gone. Reload the page.");
      const waiting = t.status === "pending";
      if (sheetStage(t, e) === "processed" || t.status === "approved" || (waiting && op !== "draft")) return no(waiting ? "It's waiting for approval. Take it back first." : "It has been approved, so it can't be changed here.");
      if (op === "draft" && !waiting) return no("This timesheet isn't waiting for approval. Reload the page.");
      const done = sheetChange(state, op, { id: t.id, lines: d.lines }, ctx);
      return done.ok ? { ok: true, notice: { save: "Your timesheet is saved.", submit: "Your timesheet is sent.", draft: "Your timesheet is a draft again.", delete: "Your timesheet is deleted." }[op] } : done;
    }
    case "approve":
    case "decline": {
      const item = approvalsFor(state, e).find((x) => x.id === d.id && x.emp === d.emp && x.kind === d.kind);
      if (!item) return no("That has been answered already, or isn't yours to answer. Reload the page.");
      const yes = op === "approve";
      const done = item.kind === "leave" ? applyTab(state, item.emp, yes ? "leave-approve" : "leave-reject", { id: item.id }, ctx) : sheetChange(state, yes ? "approve" : "decline", { id: item.id }, ctx);
      return done.ok ? { ok: true, notice: `${item.name}'s ${item.kind === "leave" ? "leave" : "timesheet"} is ${yes ? "approved" : "declined"}.` } : done;
    }
    default:
      return no("That can't be done here. Reload the page.");
  }
}

/** A timesheet changed, and a line about it in the business's history. */
function sheetChange(state: AppState, op: string, data: { id?: string; emp?: string; start?: unknown; lines?: unknown }, ctx: TabContext): ReturnType<typeof applySheet> {
  const about = sheetItem(state, data);
  const done = applySheet(state, op, data, ctx);
  if (done.ok) logBiz(state, ctx, { type: "Timesheet", ...(done.id ? sheetItem(state, { id: done.id }) : about), what: sheetWhat(op) });
  return done;
}

function saveDetails(state: AppState, e: Employee, d: Data, ctx: TabContext): PortalResult {
  const before = personalFormOf(e);
  const mine = Object.fromEntries(PORTAL_FIELDS.map((k) => [k, String(d[k] ?? "")]));
  const checked = checkPersonal({ ...before, ...mine }, ctx.today);
  if (!checked.ok) {
    const fieldErrors = Object.fromEntries(Object.entries(checked.fieldErrors).filter(([k]) => (PORTAL_FIELDS as readonly string[]).includes(k)));
    // something on file that isn't theirs to change is wrong, such as a missing last name
    return Object.keys(fieldErrors).length ? { ok: false, error: "Nothing was saved. Fix the fields marked below.", fieldErrors } : no("Nothing was saved. Ask your employer to check your name and details first.");
  }
  updatePersonalInState(state, e.id, checked.input);
  const lines = personalChanges(before, personalFormOf(e));
  if (lines.length) logChange(e, ctx.today, ctx.who, "Personal details updated in the staff portal", { at: ctx.now, tab: "details", lines });
  return { ok: true, notice: "Your details are saved." };
}
