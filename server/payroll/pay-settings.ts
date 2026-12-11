/**
 * Payroll settings (2026-12-11, from Xero's): pay calendars, public holidays and the firm's own pay items. Pure:
 * the server action loads the business's document, calls `applySetting`, then saves it.
 */
import { bringIn, takeOutAll } from "./bring-in";
import { calendarOf, calendarsOf, keepCalendar, nextDates, openCalendarId } from "./calendars";
import { checkBank, maskAccount, showBsb } from "./bank";
import { DEDUCTION_TYPES, EARNINGS_TYPES, membershipsOf, REIMBURSEMENT_TYPES, setMemberships } from "./employee-tabs";
import { earnCategoryOf, readCategory } from "./earn-category";
import { cap, r2 } from "./format";
import { holidayGroupName, holidaysBetween } from "./holidays";
import { LEAVE_AS, LEAVE_TYPES, leaveSettings, type LeaveSetting } from "./leave-book";
import { isAbn, SUPER_FUNDS } from "./super-funds";
import { todayIso } from "./overview";
import { isIsoDay } from "./timesheets";
import type { AppState, FundItem, HolidayChange, HolidayGroup, LeaveItem, LeaveKey, OrgAccount, OrgSettings, PayCalendar, PayFrom, PayFrequency, PayItem } from "./types";

export type SettingResult = { ok: true; notice: string } | { ok: false; error?: string; fieldErrors?: Record<string, string[]> };
export const SETTING_OPS = [
  "org", "calendar", "calendar-remove", "holiday", "holiday-remove", "group", "group-remove", "item", "item-remove", "item-active", "leave", "leave-remove", "leave-active", "fund", "fund-remove",
] as const;
type Data = Record<string, unknown>;

export const EARN_HOW: readonly (readonly [PayItem["how"], string])[] = [
  ["unit", "Rate for each hour or unit"],
  ["multiple", "Multiple of the ordinary rate"],
  ["fixed", "Fixed amount"],
];

export const ORG_ACCOUNTS: readonly (readonly [OrgAccount, string])[] = [
  ["bank", "Bank account"],
  ["payg", "PAYG liability"],
  ["wages", "Wages expense"],
  ["payable", "Wages payable"],
  ["super", "Superannuation liability"],
  ["superExp", "Superannuation expense"],
];
const NO_ORG: OrgSettings = { accounts: {}, logo: "", salary: false, basis: true };
/** The business's answers on the Organisation tab, or what they start as. */
export const orgSettingsOf = (state: AppState): OrgSettings => ({ ...NO_ORG, ...state.settings.org });
/** The business as its payslips write it. */
export function employerOf(state: AppState, org: { name: string; abn: string | null; state?: string | null }) {
  const { logo, salary, basis } = orgSettingsOf(state);
  return { name: org.name, abn: org.abn, state: org.state ?? null, logo, salary, basis };
}
/** The biggest logo kept, as the characters of its data URL (the browser shrinks it first). */
export const LOGO_MAX_CHARS = 200_000;

/** A super fund as the page gets it: a self-managed fund's account number is masked. */
export interface FundRow extends Omit<FundItem, "smsf"> {
  people: number;
  smsf: { esa: string; name: string; bsb: string; account: string } | null;
}

/** The account wages are paid from, as the page gets it: its number masked. */
export type PayFromRow = Omit<PayFrom, "account"> & { account: string; /** The number on file, masked; "" for none. */ kept: string };
const payFromRow = (p?: PayFrom): PayFromRow => ({ name: p?.name ?? "", bsb: p ? showBsb(p.bsb) : "", account: "", bank: p?.bank ?? "", userId: p?.userId ?? "", text: p?.text ?? "", balance: p?.balance ?? false, kept: p ? maskAccount(p.account) : "" });

export interface SettingsPage {
  org: OrgSettings;
  payFrom: PayFromRow;
  groups: (HolidayGroup & { people: number })[];
  leave: (LeaveSetting & { people: number })[];
  /** Leave loading, percent. */
  loading: number;
  funds: FundRow[];
  calendars: (PayCalendar & { people: number; open: boolean })[];
  items: PayItem[];
  holidays: HolidayChange[];
  /** States someone's holiday group is, first in the list. */
  states: string[];
}
export function settingsPageOf(state: AppState): SettingsPage {
  const open = openCalendarId(state);
  const groupPeople = (id: string) => state.emps.filter((e) => e.rec?.employment?.holiday === id).length;
  return {
    org: orgSettingsOf(state),
    payFrom: payFromRow(state.settings.payFrom),
    groups: (state.settings.groups ?? []).map((g) => ({ ...g, people: groupPeople(g.id) })),
    leave: leaveSettings(state.settings.leaveItems).map((t) => ({ ...t, people: state.emps.filter((e) => e.rec?.leave?.types.some((x) => x.key === t.key)).length })),
    loading: state.settings.loadPct ?? LOADING,
    funds: (state.settings.funds ?? []).map(({ smsf, ...f }) => ({
      ...f,
      smsf: smsf ? { esa: smsf.esa, name: smsf.bank.name, bsb: showBsb(smsf.bank.bsb), account: maskAccount(smsf.bank.account) } : null,
      people: state.emps.filter((e) => membershipsOf(e).some((m) => inFund(m, f))).length,
    })),
    calendars: calendarsOf(state).map((c) => ({ ...c, ...(c.id === open ? nextDates(state) : {}), open: c.id === open, people: state.emps.filter((e) => e.inc !== false && calendarOf(state, e).id === c.id).length })),
    items: state.settings.items ?? [],
    holidays: state.settings.holidays ?? [],
    states: [...new Set(state.emps.map((e) => e.rec?.employment?.holiday ?? "").filter(Boolean))].sort(),
  };
}

/** Leave loading when nothing else is set, percent. */
const LOADING = 17.5;
/** A membership of one of the business's own funds. */
const inFund = (m: { name: string; usi: string; abn: string }, f: Pick<FundItem, "name" | "usi" | "abn">): boolean => m.name.toLowerCase() === f.name.toLowerCase() && (!m.usi || m.usi === f.usi) && (!m.abn || m.abn === f.abn);

const text = (v: unknown, max: number): string => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const done = (notice: string): SettingResult => ({ ok: true, notice });
const no = (fieldErrors: Record<string, string[]>): SettingResult => ({ ok: false, fieldErrors });

export function applySetting(state: AppState, op: string, data: unknown, newId: () => string): SettingResult {
  const d: Data = data && typeof data === "object" ? (data as Data) : {};
  const result = run(state, op, d, newId);
  if (result.ok && bringIn(state).length) result.notice += " The open pay run is back in draft: check the pays there.";
  return result;
}

/** A change to everyone's pay: they are all un-confirmed in the open run. A confirmed run is locked (locked-run.ts). */
function redraft(state: AppState): void {
  if (!state.run || state.run.status === "gross") return;
  state.run.status = "draft";
  state.run.confirmed = {};
}

function run(state: AppState, op: string, d: Data, newId: () => string): SettingResult {
  switch (op) {
    case "org": return saveOrg(state, d);
    case "group": return saveGroup(state, d, newId);
    case "group-remove": {
      const g = state.settings.groups?.find((x) => x.id === d.id);
      if (!g) return { ok: false, error: "That holiday group is gone. Reload the page." };
      const n = state.emps.filter((e) => e.rec?.employment?.holiday === g.id).length;
      if (n) return { ok: false, error: `${n === 1 ? "1 employee is" : `${n} employees are`} in ${g.name}. Move them to another holiday group first, on their Employment tab.` };
      keep(state, "groups", state.settings.groups!.filter((x) => x !== g));
      keep(state, "holidays", (state.settings.holidays ?? []).filter((h) => h.state !== g.id));
      return done(`${g.name} is removed.`);
    }
    case "leave": return saveLeave(state, d, newId);
    case "leave-remove": {
      const t = leaveSettings(state.settings.leaveItems).find((x) => x.key === d.key && x.own);
      if (!t) return { ok: false, error: "That leave type is gone. Reload the page." };
      const n = state.emps.filter((e) => e.rec?.leave?.types.some((x) => x.key === t.key) || e.rec?.leave?.requests.some((x) => x.key === t.key)).length;
      if (n) return { ok: false, error: `${n === 1 ? "1 employee has" : `${n} employees have`} ${t.label}. Make it inactive instead: it won't be offered any more.` };
      keep(state, "leaveItems", state.settings.leaveItems!.filter((x) => x.key !== t.key));
      return done(`${t.label} is removed.`);
    }
    case "leave-active": {
      const t = leaveSettings(state.settings.leaveItems).find((x) => x.key === d.key);
      if (!t) return { ok: false, error: "That leave type is gone. Reload the page." };
      putLeave(state, t, { off: d.on !== true });
      return done(`${t.label} is ${d.on === true ? "active" : "inactive"}.`);
    }
    case "fund": return saveFund(state, d, newId);
    case "fund-remove": {
      const f = state.settings.funds?.find((x) => x.id === d.id);
      if (!f) return { ok: false, error: "That fund is gone. Reload the page." };
      keep(state, "funds", state.settings.funds!.filter((x) => x !== f));
      return done(`${f.name} is removed.`);
    }
    case "item-active": {
      const item = state.settings.items?.find((x) => x.id === d.id);
      if (!item) return { ok: false, error: "That pay item is gone. Reload the page." };
      if (d.on === true) delete item.off;
      else item.off = true;
      return done(`${item.name} is ${d.on === true ? "active" : "inactive"}.`);
    }
    case "calendar": return saveCalendar(state, d, newId);
    case "calendar-remove": {
      const c = calendarsOf(state).find((x) => x.id === d.id);
      if (!c || !state.calendars) return { ok: false, error: "That pay frequency is gone. Reload the page." };
      if (state.calendars.length < 2) return { ok: false, error: "A business needs one pay frequency." };
      const people = state.emps.filter((e) => calendarOf(state, e).id === c.id).length;
      if (people) return { ok: false, error: `${people === 1 ? "1 employee is" : `${people} employees are`} paid on ${c.name}. Move them to another one first, on their Employment tab.` };
      if (c.id === openCalendarId(state)) return { ok: false, error: `${c.name} is the one open on the pay run screen. Generate a pay run on another one first.` };
      state.calendars = state.calendars.filter((x) => x.id !== c.id);
      return done(`${c.name} is removed.`);
    }
    case "holiday": {
      const name = text(d.name, 60);
      const date = text(d.date, 10);
      const states = (Array.isArray(d.states) ? d.states : []).filter((s): s is string => !!holidayGroupName(String(s), state.settings.groups));
      const err: Record<string, string[]> = {};
      if (!name) err.name = ["Enter the holiday's name."];
      if (!isIsoDay(date)) err.date = [date ? "Enter a date, day first, like 24/03/2026." : "Choose the date."];
      if (!states.length) err.states = ["Choose who gets it."];
      if (Object.keys(err).length) return no(err);
      const list = state.settings.holidays ?? [];
      const fresh = states.filter((s) => !holidaysBetween(list, s, date, date).length);
      if (!fresh.length) return no({ date: ["That day is a public holiday there already."] });
      const rest = list.filter((h) => !(h.date === date && fresh.includes(h.state)));
      // one of the calendar's own, put back, is only let in again
      const added = fresh.filter((s) => !holidaysBetween(rest, s, date, date).length);
      keep(state, "holidays", [...rest, ...added.map((s) => ({ date, name, state: s, on: true }))]);
      return done(`${name} is added.`);
    }
    case "holiday-remove": {
      const date = text(d.date, 10);
      const at = text(d.state, 12);
      const [was] = holidaysBetween(state.settings.holidays, at, date, date);
      if (!was) return { ok: false, error: "That holiday is gone. Reload the page." };
      const rest = (state.settings.holidays ?? []).filter((h) => !(h.date === date && h.state === at));
      // one of the calendar's own has to be kept out by name
      if (holidaysBetween(rest, at, date, date).length) rest.push({ date, name: was.name, state: at, on: false });
      state.settings.holidays = rest;
      return done(`${was.name} is removed.`);
    }
    case "item": return saveItem(state, d, newId);
    case "item-remove": {
      const item = state.settings.items?.find((x) => x.id === d.id);
      if (!item) return { ok: false, error: "That pay item is gone. Reload the page." };
      const users = state.emps.filter((e) => e.rec?.template?.some((l) => l.item === item.id)).length;
      if (users) return { ok: false, error: `${item.name} is on ${users === 1 ? "1 employee's pay template" : `${users} pay templates`}. Take it off there first.` };
      state.settings.items = state.settings.items!.filter((x) => x !== item);
      if (!state.settings.items.length) delete state.settings.items;
      return done(`${item.name} is removed.`);
    }
    default: return { ok: false, error: "That can't be done here. Reload the page." };
  }
}

/** Puts a list in the settings, or takes it out when it is empty. */
function keep<K extends "groups" | "holidays" | "leaveItems" | "funds">(state: AppState, k: K, list: NonNullable<AppState["settings"][K]>): void {
  if (list.length) state.settings[k] = list as AppState["settings"][K];
  else delete state.settings[k];
}

function saveOrg(state: AppState, d: Data): SettingResult {
  const given = d.accounts && typeof d.accounts === "object" ? (d.accounts as Data) : {};
  const accounts: OrgSettings["accounts"] = {};
  for (const [k] of ORG_ACCOUNTS) {
    const code = text(given[k], 20);
    if (code) accounts[k] = code;
  }
  const logo = String(d.logo ?? "");
  if (logo && !/^data:image\/(jpeg|png);base64,[A-Za-z0-9+/]+={0,2}$/.test(logo)) return no({ logo: ["Choose a JPG or PNG picture."] });
  if (logo.length > LOGO_MAX_CHARS) return no({ logo: ["That picture is too big. Choose a smaller one."] });
  if (d.payFrom && typeof d.payFrom === "object") {
    const from = checkPayFrom(d.payFrom as Data, state.settings.payFrom);
    if (!from.ok) return no(from.fieldErrors);
    if (from.payFrom) state.settings.payFrom = from.payFrom;
    else delete state.settings.payFrom;
  }
  state.settings.org = { accounts, logo, salary: d.salary === true, basis: d.basis === true };
  return done("The organisation settings are saved.");
}

/** The account wages are paid from. All of it blank takes it off; a blank account number keeps the one on file. */
function checkPayFrom(d: Data, old?: PayFrom): { ok: true; payFrom: PayFrom | null } | { ok: false; fieldErrors: Record<string, string[]> } {
  const typed = text(d.account, 20);
  const bank = text(d.bank, 10).toUpperCase();
  const userId = text(d.userId, 10).replace(/\s/g, "");
  if (!typed && !text(d.name, 60) && !text(d.bsb, 10) && !bank) return { ok: true, payFrom: null };
  const checked = checkBank({ name: d.name, bsb: d.bsb, account: typed || old?.account || "" }, { name: "pname", bsb: "pbsb", account: "pacc" });
  const err: Record<string, string[]> = checked.ok ? {} : checked.fieldErrors;
  // a bank file has room for nine
  if (checked.ok && checked.bank.account.length > 9) err.pacc = ["A bank file only takes an account number of up to 9 digits."];
  if (!/^[A-Z]{3}$/.test(bank)) err.pbank = ["Enter your bank's three letters, like CBA."];
  if (userId && !/^\d{1,6}$/.test(userId)) err.puser = ["A direct entry user ID has up to 6 digits."];
  if (!checked.ok || Object.keys(err).length) return { ok: false, fieldErrors: err };
  return { ok: true, payFrom: { ...checked.bank, bank, userId, text: text(d.text, 18), balance: d.balance === true } };
}

function saveGroup(state: AppState, d: Data, newId: () => string): SettingResult {
  const list = state.settings.groups ?? [];
  const id = text(d.id, 12);
  const old = id ? list.find((g) => g.id === id) : undefined;
  if (id && !old) return { ok: false, error: "That holiday group is gone. Reload the page." };
  const name = text(d.name, 40);
  if (!name) return no({ name: ["Enter a name."] });
  if (/^[A-Z]{2,3}$/.test(name) && holidayGroupName(name)) return no({ name: ["That is a state's own group."] });
  if (list.some((g) => g !== old && g.name.toLowerCase() === name.toLowerCase())) return no({ name: ["Another holiday group has this name."] });
  if (old) {
    old.name = name;
    return done(`${name} is saved.`);
  }
  const g: HolidayGroup = { id: `g${newId().replace(/[^a-z0-9]/gi, "").slice(0, 8).toLowerCase()}`, name };
  state.settings.groups = [...list, g];
  // it can start with a state's holidays, which are its own to change from then on
  const from = text(d.from, 3);
  const year = /^\d{4}$/.test(String(d.year)) ? Number(d.year) : 0;
  if (from && holidayGroupName(from) && year) {
    const days = holidaysBetween(state.settings.holidays, from, `${year}-01-01`, `${year + 2}-12-31`);
    keep(state, "holidays", [...(state.settings.holidays ?? []), ...days.map((h) => ({ ...h, state: g.id, on: true }))]);
  }
  return done(`${name} is added.`);
}

/** Changes one leave type's line in the settings, making it for one of Payroll's own. */
function putLeave(state: AppState, t: LeaveSetting, part: Partial<LeaveItem>): void {
  const list = state.settings.leaveItems ?? [];
  const old = list.find((x) => x.key === t.key);
  const next: LeaveItem = { ...(old ?? { key: t.key, hours: t.hours, show: t.show }), ...part };
  if (!next.off) delete next.off;
  state.settings.leaveItems = old ? list.map((x) => (x === old ? next : x)) : [...list, next];
}

function saveLeave(state: AppState, d: Data, newId: () => string): SettingResult {
  const all = leaveSettings(state.settings.leaveItems);
  const key = text(d.key, 40);
  const old = key ? all.find((t) => t.key === key) : undefined;
  if (key && !old) return { ok: false, error: "That leave type is gone. Reload the page." };
  const own = !old || old.own;
  const err: Record<string, string[]> = {};
  const name = own ? text(d.name, 60) : (old?.label ?? "");
  const as = LEAVE_AS.find(([k]) => k === d.as)?.[0];
  if (own && !name) err.name = ["Enter a name."];
  if (own && all.some((t) => t !== old && t.label.toLowerCase() === name.toLowerCase())) err.name = ["Another leave type has this name."];
  // family violence leave is never named on a payslip, and nothing may hint at it
  if (own && /violence|\bfdv\b|\bdv\b/i.test(name)) err.name = ["Payroll has this one already, as Special leave. It can't be named on a payslip."];
  if (own && !as) err.as = ["Choose how it is paid."];
  const figure = (k: string, max: number, msg: string): number => {
    const s = String(d[k] ?? "").replace(/[,%\s]/g, "");
    if (!s) return 0;
    const n = /^\d+(\.\d+)?$/.test(s) ? Number(s) : NaN;
    if (!(n <= max)) err[k] = [msg];
    return n;
  };
  const hours = figure("hours", 2000, "Enter the hours in a year.");
  const loading = key === "al" ? figure("loading", 100, "Enter a percentage, like 17.5.") : 0;
  if (Object.keys(err).length) return no(err);
  const show = key !== "fdv" && d.show === true;
  if (old) putLeave(state, old, { hours, show, ...(own ? { name, as } : {}) });
  else state.settings.leaveItems = [...(state.settings.leaveItems ?? []), { key: `x${newId()}` as LeaveKey, name, as, hours, show }];
  if (key === "al" && loading !== (state.settings.loadPct ?? LOADING)) {
    state.settings.loadPct = loading;
    for (const e of state.emps) e.loadPct = loading;
    redraft(state);
  }
  return done(`${name} is ${old ? "saved" : "added"}.`);
}

function saveFund(state: AppState, d: Data, newId: () => string): SettingResult {
  const list = state.settings.funds ?? [];
  const id = text(d.id, 40);
  const old = id ? list.find((f) => f.id === id) : undefined;
  if (id && !old) return { ok: false, error: "That fund is gone. Reload the page." };
  const listed = SUPER_FUNDS.find((f) => f.usi === d.listed);
  const own = d.smsf === true;
  const err: Record<string, string[]> = {};
  const name = listed?.name ?? text(d.name, 80);
  const abn = listed?.abn ?? text(d.abn, 20).replace(/\s/g, "");
  const usi = own ? "" : (listed?.usi ?? text(d.usi, 20).replace(/\s/g, "").toUpperCase());
  const esa = text(d.esa, 40);
  if (!name) err.name = ["Enter the fund's name."];
  else if (list.some((f) => f !== old && f.name.toLowerCase() === name.toLowerCase())) err.name = ["This fund is listed already."];
  if (!isAbn(abn)) err.abn = [abn ? "That ABN isn't valid. Check its 11 digits." : "Enter the fund's ABN."];
  if (!own && !/^[A-Z0-9]{9,20}$/.test(usi)) err.usi = [usi ? "A USI has 9 to 20 letters and numbers, like STA0100AU." : "Enter the fund's USI."];
  let smsf: FundItem["smsf"];
  if (own) {
    if (!/^[A-Za-z0-9]{3,16}$/.test(esa)) err.esa = [esa ? "An electronic service address is letters and numbers, up to 16." : "Enter the fund's electronic service address."];
    const bank = checkBank({ name: d.bname, bsb: d.bsb, account: text(d.account, 20) || old?.smsf?.bank.account || "" }, { name: "bname", bsb: "bsb", account: "account" });
    if (!bank.ok) Object.assign(err, bank.fieldErrors);
    else smsf = { esa, bank: bank.bank };
  }
  if (Object.keys(err).length) return no(err);
  const f: FundItem = { id: old?.id ?? newId(), name, abn, usi, employer: text(d.employer, 30), ...(smsf ? { smsf } : {}) };
  if (old) {
    // memberships follow the fund's new details
    for (const e of state.emps) {
      const all = membershipsOf(e);
      if (all.some((m) => inFund(m, old))) setMemberships(e, all.map((m) => (inFund(m, old) ? { ...m, name, abn, usi } : m)));
    }
  }
  state.settings.funds = old ? list.map((x) => (x === old ? f : x)) : [...list, f];
  return done(`${name} is ${old ? "saved" : "added"}.`);
}

function saveCalendar(state: AppState, d: Data, newId: () => string): SettingResult {
  const all = calendarsOf(state);
  const id = text(d.id, 40);
  const old = id ? all.find((c) => c.id === id) : undefined;
  if (id && !old) return { ok: false, error: "That pay frequency is gone. Reload the page." };
  const freq = (["weekly", "fortnightly", "monthly"] as const).find((f) => f === d.freq) as PayFrequency | undefined;
  const name = text(d.name, 40) || (freq ? cap(freq) : "");
  const start = text(d.start, 10);
  const pay = text(d.pay, 10);
  const err: Record<string, string[]> = {};
  if (!freq) err.freq = ["Choose how often."];
  if (!isIsoDay(start)) err.start = ["Choose the first day of the next pay period."];
  if (!isIsoDay(pay)) err.pay = ["Choose the next payment date."];
  else if (!err.start && pay < start) err.pay = ["This is before the pay period starts."];
  if (name && all.some((c) => c.id !== id && c.name.toLowerCase() === name.toLowerCase())) err.name = ["Another pay frequency has this name."];
  if (Object.keys(err).length || !freq) return no(err);
  // an unscheduled run on the screen: its dates are its own, and only the calendar's wait changes
  const { back } = state.settings;
  if (back && old && id === openCalendarId(state) && freq !== old.freq) return no({ freq: ["Finish or discard the unscheduled pay run first."] });
  const c: PayCalendar = { id: old?.id ?? newId(), name, freq, start, pay };
  state.calendars = old ? all.map((x) => (x.id === c.id ? c : x)) : [...all, c];
  if (back && old && c.id === openCalendarId(state)) Object.assign(back, { start, pay });
  else if (old && c.id === openCalendarId(state)) {
    const was = nextDates(state);
    if (state.settings.freq !== freq || was.start !== start || was.pay !== pay) {
      if (state.run?.status === "gross") {
        // a confirmed run keeps its own dates: it is put away, and its payslips stay on file
        takeOutAll(state);
        state.run = null;
      }
      Object.assign(state.settings, { freq, start, pay });
      redraft(state);
    }
  }
  keepCalendar(state);
  return done(`${name} is ${old ? "saved" : "added"}.`);
}

function saveItem(state: AppState, d: Data, newId: () => string): SettingResult {
  const list = state.settings.items ?? [];
  const id = text(d.id, 40);
  const old = id ? list.find((x) => x.id === id) : undefined;
  if (id && !old) return { ok: false, error: "That pay item is gone. Reload the page." };
  const kind = old?.kind ?? (["earn", "ded", "reimb"] as const).find((k) => k === d.kind);
  const name = text(d.name, 60);
  const how = EARN_HOW.find(([k]) => k === d.how)?.[0] ?? "unit";
  const typed = String(d.rate ?? "").replace(/[$,\s]/g, "");
  const rate = kind === "earn" ? (/^\d+(\.\d+)?$/.test(typed) ? Number(typed) : NaN) : 0;
  const err: Record<string, string[]> = {};
  if (!kind) err.kind = ["Choose what it is."];
  if (!name) err.name = ["Enter a name."];
  const taken = [...EARNINGS_TYPES, "Ordinary hours", ...DEDUCTION_TYPES, ...REIMBURSEMENT_TYPES, ...LEAVE_TYPES.map((t) => t.label), ...list.filter((x) => x.id !== id).map((x) => x.name)];
  if (taken.some((n) => n.toLowerCase() === name.toLowerCase())) err.name = ["Another pay item has this name."];
  if (kind === "earn" && !(rate > 0)) err.rate = [how === "multiple" ? "Enter how many times the ordinary rate, like 1.5." : "Enter an amount."];
  // one from before categories keeps the one it meant until another is chosen
  const cat = kind !== "earn" ? {} : readCategory(old && d.as === undefined ? { as: earnCategoryOf(old), sub: old.sub ?? "OD" } : d, todayIso());
  if ("errors" in cat) Object.assign(err, cat.errors);
  if (Object.keys(err).length || !kind || "errors" in cat) return no(err);
  const item: PayItem = { id: old?.id ?? newId(), kind, name, ...cat, how: kind === "earn" ? how : "unit", rate: kind === "earn" ? (how === "multiple" ? Math.round(rate * 10000) / 10000 : r2(rate)) : 0, ote: kind === "earn" && d.ote === true, tax: kind === "reimb" ? false : d.tax === true, ...(kind === "ded" ? { noSuper: d.noSuper === true, noW1: d.noW1 === true } : {}), account: text(d.account, 20), ...(old?.off ? { off: true } : {}) };
  state.settings.items = old ? list.map((x) => (x.id === id ? item : x)) : [...list, item];
  const used = state.emps.filter((e) => e.rec?.template?.some((l) => l.item === item.id));
  for (const e of used) for (const l of e.rec!.template!) if (l.item === item.id) l.type = name;
  if (used.length && JSON.stringify(old) !== JSON.stringify(item)) redraft(state);
  return done(`${name} is ${old ? "saved" : "added"}.`);
}
