"use client";

import { useState } from "react";
import {
  AU_STATES, dayMonthYear, DEDUCTION_TYPES, EARN_HOW, EARNINGS_TYPES, formatAbnDigits, holidayGroupName, holidayGroups, holidaysBetween, hours, LEAVE_AS, money, REIMBURSEMENT_TYPES, STATE_NAME,
  SUPER_FUNDS, type FundRow, type LeaveSetting, type PayFrequency, type PayItem, type SettingsPage as SettingsData,
  type Setup, ALLOWANCE_KINDS, categoryWords, EARN_CATEGORIES, earnCategory, earnCategoryOf, lumpYearLabel, todayIso,
} from "@server/payroll";
import { settingsAction } from "@/app/employee-actions";
import { Ask, Check, Day, Dialog, Empty, Field, Note, Pick, Problem, Text, useOp } from "@/components/employees/tabs/kit";
import { Tile, type Tone } from "@/components/employees/PersonalFields";
import { RowMenu } from "@/components/leave/leave-kit";
import { SetupNote } from "@/components/setup/SetupPage";
import { AccountField } from "@/components/ui/AccountField";
import { Duo, type DuoName } from "@/components/ui/duo-icons";
import type { FormState } from "@/lib/form-state";
import { useToast } from "@/lib/use-toast";
import { OrgTab } from "./OrgTab";

type Tab = "org" | "freq" | "holidays" | "items" | "super";
const TABS: readonly (readonly [Tab, string])[] = [["org", "Organisation"], ["freq", "Pay frequencies"], ["holidays", "Holidays"], ["items", "Pay items"], ["super", "Superannuation"]];
const FREQS: readonly (readonly [PayFrequency, string])[] = [["weekly", "Weekly"], ["fortnightly", "Fortnightly"], ["monthly", "Monthly"]];
const LEADS: Record<Exclude<Tab, "org">, string> = {
  freq: "How often people are paid. With more than one, each employee's is chosen on their Employment tab, and you choose which one to pay when you generate a pay run.",
  holidays: "The public holidays of each state, and of any group you add. They are taken out of leave requests, and go on the pay of everyone in that holiday group whose Employment tab includes them.",
  items: "The earnings, deductions, reimbursements and leave your employees can have. Add your own for anything Payroll doesn't have.",
  super: "The super funds the business pays into. They come first when you add a membership to an employee.",
};
/** What a leave type comes to, in words. */
const leaveWords = (t: LeaveSetting): string =>
  [t.own ? (LEAVE_AS.find(([k]) => k === t.as)?.[1] ?? "") : t.paid ? "Paid leave" : "Unpaid leave", t.hours > 0 ? `${hours(t.hours)} hours a year` : "", t.show ? "balance on payslips" : ""].filter(Boolean).join(", ");
const KINDS: readonly (readonly [PayItem["kind"], string, string, DuoName, Tone, readonly string[]])[] = [
  ["earn", "Earnings", "Earnings rate", "note", "amber", EARNINGS_TYPES],
  ["ded", "Deductions", "Deduction", "minus", "pink", DEDUCTION_TYPES],
  ["reimb", "Reimbursements", "Reimbursement", "receipt", "violet", REIMBURSEMENT_TYPES],
];
const weekday = new Intl.DateTimeFormat("en-AU", { weekday: "long", timeZone: "UTC" });
const weekdayOf = (d: string) => weekday.format(new Date(`${d}T00:00:00Z`));
const people = (n: number) => (n === 1 ? "1 employee" : `${n} employees`);

/** Sends one change (`settingsAction`; a preview page passes its own). */
export type SettingOp = (op: string, data: unknown) => Promise<FormState>;
type Calendar = SettingsData["calendars"][number];
type Removing = { title: string; text: string; op: string; data: unknown };

/** What a pay item comes to, in words. */
function itemWords(x: PayItem): string {
  if (x.kind === "ded") return [x.tax ? "Comes off before tax" : "Comes off after tax", x.noSuper && "reduces super guarantee", (x.noW1 ?? x.tax) !== x.tax && (x.tax ? "counted in W1" : "left out of W1")].filter(Boolean).join(", ");
  if (x.kind === "reimb") return "Added to the pay, with no tax";
  const rate = x.how === "multiple" ? `${x.rate} times the ordinary rate` : x.how === "fixed" ? `${money(x.rate)} each pay` : `${money(x.rate)} an hour or unit`;
  return [categoryWords(x), rate, x.tax ? "taxed" : "not taxed", x.ote ? "counts for super" : "no super"].join(", ");
}

/**
 * Payroll settings (/o/[id]/settings; 2026-12-11, from Xero's): the pay frequencies, the public holidays and the
 * firm's own pay items. View-only people see it with nothing to press.
 */
export function SettingsPage({ companyId, first, setup, home, settings, today, canEdit, run }: { companyId: string; /** The tab it opens on. */ first?: string; setup?: Setup; /** The business's own state, "VIC". */ home?: string | null; settings: SettingsData; today: string; canEdit: boolean; run?: SettingOp }) {
  const [tab, setTab] = useState<Tab>(TABS.find(([k]) => k === first)?.[0] ?? "org");
  const [state, setState] = useState(settings.states[0] ?? home ?? "NSW");
  const [year, setYear] = useState(+today.slice(0, 4));
  const [calendar, setCalendar] = useState<Calendar | "new" | null>(null);
  const [holiday, setHoliday] = useState(false);
  const [group, setGroup] = useState<{ id: string; name: string } | "new" | null>(null);
  const [leave, setLeave] = useState<LeaveSetting | null>(null);
  const [fund, setFund] = useState<FundRow | "new" | null>(null);
  const [inactive, setInactive] = useState(false);
  /** The Organisation tab has something typed that isn't saved: a press on another tab asks first. */
  const [dirty, setDirty] = useState(false);
  const [leaving, setLeaving] = useState<Tab | null>(null);
  const [item, setItem] = useState<PayItem | "new" | null>(null);
  const [removing, setRemoving] = useState<Removing | null>(null);
  const { say, node: toast } = useToast();
  const send: SettingOp = run ?? ((op, data) => settingsAction(companyId, op, data));
  const op = useOp(send, say);

  const places = holidayGroups(settings.groups);
  // a group that was removed while it was chosen
  const at = places.some(([id]) => id === state) ? state : "NSW";
  const place = holidayGroupName(at, settings.groups);
  const ownGroup = settings.groups.find((g) => g.id === at);
  const go = (k: Tab) => (op.clear(), setDirty(false), setTab(k));
  const hidden = settings.items.filter((x) => x.off).length + settings.leave.filter((t) => t.off).length;
  const days = holidaysBetween(settings.holidays, at, `${year}-01-01`, `${year}-12-31`);
  const own = (date: string) => settings.holidays.some((h) => h.on && h.state === at && h.date === date);
  const removed = settings.holidays.filter((h) => !h.on && h.state === at && h.date.startsWith(String(year))).sort((a, b) => a.date.localeCompare(b.date));
  const add: Record<Exclude<Tab, "org">, readonly [string, () => void]> = {
    freq: ["Add pay frequency", () => setCalendar("new")],
    holidays: ["Add holiday", () => setHoliday(true)],
    items: ["Add pay item", () => setItem("new")],
    super: ["Add super fund", () => setFund("new")],
  };

  return (
    <div className="emps lt">
      {setup && canEdit && <SetupNote companyId={companyId} setup={setup} />}
      <section className="emp-panel" aria-labelledby="ps-title" aria-busy={op.busy}>
        <div className="emp-bar">
          <h2 id="ps-title">Payroll settings</h2>
          <div className="seg" role="group" aria-label="Payroll settings">
            {TABS.map(([k, label]) => (
              <button key={k} type="button" aria-pressed={tab === k} onClick={() => (k === tab ? undefined : dirty ? setLeaving(k) : go(k))}>
                {label}
              </button>
            ))}
          </div>
          <span className="grow" />
          {canEdit && tab !== "org" && (
            <button type="button" className="bbtn primary lt-new" onClick={add[tab][1]}>
              <Duo name="plus" size={16} stroke={2.2} />
              {add[tab][0]}
            </button>
          )}
        </div>
        {tab === "org" && <OrgTab companyId={companyId} org={settings.org} payFrom={settings.payFrom} run={send} say={say} canEdit={canEdit} onDirty={setDirty} />}
        {tab !== "org" && <div className="ps-body">
          {!removing && <Problem error={op.error} />}
          <p className="ps-lead">{LEADS[tab]}</p>

          {tab === "freq" && (
            <ul className="ps-list">
              {settings.calendars.map((c) => (
                <li key={c.id}>
                  <Tile icon="cal" tone="blue" />
                  <span className="ps-t">
                    <b>
                      {c.name}
                      {c.open && settings.calendars.length > 1 && <span className="emp-pill lv-pill ok">On the pay run screen</span>}
                    </b>
                    <small>
                      {FREQS.find(([k]) => k === c.freq)?.[1]}. Next pay period starts {c.start ? dayMonthYear(c.start) : "(not set)"}, paid {c.pay ? dayMonthYear(c.pay) : "(not set)"}
                    </small>
                  </span>
                  <span className="ps-end">{people(c.people)}</span>
                  {canEdit && (
                    <RowMenu
                      label={`More for ${c.name}`}
                      items={[
                        ["Edit", () => setCalendar(c)],
                        ...(settings.calendars.length > 1 ? [["Remove", () => setRemoving({ title: `Remove ${c.name}?`, text: "Nobody can be paid on it any more. Pay runs already confirmed stay as they are.", op: "calendar-remove", data: { id: c.id } })] as const] : []),
                      ]}
                    />
                  )}
                </li>
              ))}
            </ul>
          )}

          {tab === "holidays" && (
            <>
              <div className="lt-filters">
                <select className="inv-input inv-select" aria-label="Holiday group" value={at} onChange={(e) => setState(e.target.value)}>
                  {places.map(([id, name]) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
                </select>
                <select className="inv-input inv-select" aria-label="Year" value={year} onChange={(e) => setYear(+e.target.value)}>
                  {[-1, 0, 1, 2].map((k) => (
                    <option key={k}>{+today.slice(0, 4) + k}</option>
                  ))}
                </select>
                {canEdit && (
                  <button type="button" className="bbtn" onClick={() => setGroup("new")}>
                    <Duo name="plus" size={15} stroke={2.2} />
                    Add group
                  </button>
                )}
                {canEdit && ownGroup && (
                  <RowMenu
                    label={`More for ${ownGroup.name}`}
                    items={[
                      ["Rename", () => setGroup(ownGroup)],
                      ["Remove group", () => setRemoving({ title: `Remove ${ownGroup.name}?`, text: "The group and its holidays are taken off Payroll settings.", op: "group-remove", data: { id: ownGroup.id } })],
                    ]}
                  />
                )}
              </div>
              {days.length ? (
                <ul className="ps-list tight">
                  {days.map((h) => (
                    <li key={h.date}>
                      <span className="lv-page sky" aria-hidden="true">
                        <small>{dayMonthYear(h.date).split(" ")[1]}</small>
                        <b className="num">{+h.date.slice(8)}</b>
                      </span>
                      <span className="ps-t">
                        <b>
                          {h.name}
                          {own(h.date) && <span className="emp-pill lv-pill off">Added by you</span>}
                        </b>
                        <small>
                          {weekdayOf(h.date)}, {dayMonthYear(h.date)}
                        </small>
                      </span>
                      {canEdit && <RowMenu label={`More for ${h.name}`} items={[["Remove", () => setRemoving({ title: `Remove ${h.name}?`, text: `${dayMonthYear(h.date)} is an ordinary day in ${place} from now on, for everyone in that holiday group.`, op: "holiday-remove", data: { date: h.date, state: at } })]]} />}
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty title="No public holidays" text={ownGroup ? `Add the days ${ownGroup.name} has off.` : "None are listed for this state and year."} />
              )}
              {removed.length > 0 && (
                <section className="ps-part">
                  <h4>Removed</h4>
                  <ul className="ps-list tight">
                    {removed.map((h) => (
                      <li key={h.date}>
                        <span className="lv-page grey" aria-hidden="true">
                          <small>{dayMonthYear(h.date).split(" ")[1]}</small>
                          <b className="num">{+h.date.slice(8)}</b>
                        </span>
                        <span className="ps-t">
                          <b>{h.name}</b>
                          <small>
                            {weekdayOf(h.date)}, {dayMonthYear(h.date)}
                          </small>
                        </span>
                        {canEdit && (
                          <button type="button" className="bbtn" disabled={op.busy} onClick={() => op.send("holiday", { name: h.name, date: h.date, states: [at] })}>
                            Put back
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </>
          )}

          {tab === "items" && hidden > 0 && <Check label="Show inactive items" checked={inactive} onChange={setInactive} />}
          {tab === "items" &&
            KINDS.map(([kind, title, , icon, tone, builtIn]) => {
              const list = settings.items.filter((x) => x.kind === kind && (inactive || !x.off));
              return (
                <section className="ps-part" key={kind}>
                  <h4>{title}</h4>
                  {list.length > 0 && (
                    <ul className="ps-list">
                      {list.map((x) => (
                        <li key={x.id}>
                          <Tile icon={icon} tone={tone} />
                          <span className="ps-t">
                            <b>
                              {x.name}
                              {x.off && <span className="emp-pill lv-pill off">Inactive</span>}
                            </b>
                            <small>
                              {itemWords(x)}
                              {x.account && `. Account ${x.account}`}
                            </small>
                          </span>
                          {canEdit && (
                            <RowMenu
                              label={`More for ${x.name}`}
                              items={[
                                ["Edit", () => setItem(x)],
                                [x.off ? "Make active" : "Make inactive", () => op.send("item-active", { id: x.id, on: !!x.off })],
                                ["Remove", () => setRemoving({ title: `Remove ${x.name}?`, text: "It can't be added to a pay template any more. Payslips that have it keep it.", op: "item-remove", data: { id: x.id } })],
                              ]}
                            />
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                  <p className="ps-none">
                    Included with Payroll: {kind === "earn" ? "Ordinary hours, " : ""}
                    {builtIn.join(", ")}.
                  </p>
                </section>
              );
            })}

          {tab === "items" && (
            <section className="ps-part">
              <h4>Leave</h4>
              <ul className="ps-list">
                {settings.leave
                  .filter((t) => inactive || !t.off)
                  .map((t) => (
                    <li key={t.key}>
                      <Tile icon="sun" tone={t.paid ? "green" : "grey"} />
                      <span className="ps-t">
                        <b>
                          {t.label}
                          {t.off && <span className="emp-pill lv-pill off">Inactive</span>}
                          {t.own && <span className="emp-pill lv-pill off">Added by you</span>}
                        </b>
                        <small>
                          {leaveWords(t)}
                          {t.key === "al" && `, ${settings.loading}% leave loading`}
                        </small>
                      </span>
                      <span className="ps-end">{t.people > 0 && people(t.people)}</span>
                      {canEdit && (
                        <RowMenu
                          label={`More for ${t.label}`}
                          items={[
                            ["Edit", () => setLeave(t)],
                            [t.off ? "Make active" : "Make inactive", () => op.send("leave-active", { key: t.key, on: !!t.off })],
                            ...(t.own ? [["Remove", () => setRemoving({ title: `Remove ${t.label}?`, text: "It can't be given to an employee any more. Payslips that have it keep it.", op: "leave-remove", data: { key: t.key } })] as const] : []),
                          ]}
                        />
                      )}
                    </li>
                  ))}
              </ul>
            </section>
          )}

          {tab === "super" &&
            (settings.funds.length ? (
              <ul className="ps-list">
                {settings.funds.map((f) => (
                  <li key={f.id}>
                    <Tile icon="coins" tone="green" />
                    <span className="ps-t">
                      <b>
                        {f.name}
                        {f.smsf && <span className="emp-pill lv-pill off">Self-managed</span>}
                      </b>
                      <small>{[f.usi && `USI ${f.usi}`, `ABN ${formatAbnDigits(f.abn)}`, f.employer && `Employer number ${f.employer}`].filter(Boolean).join(", ")}</small>
                    </span>
                    <span className="ps-end">{people(f.people)}</span>
                    {canEdit && (
                      <RowMenu
                        label={`More for ${f.name}`}
                        items={[
                          ["Edit", () => setFund(f)],
                          ["Remove", () => setRemoving({ title: `Remove ${f.name}?`, text: f.people ? "Employees who belong to it keep their membership. It just isn't listed for new ones." : "It isn't listed for new memberships any more.", op: "fund-remove", data: { id: f.id } })],
                        ]}
                      />
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <Empty icon={<Duo name="coins" size={26} line />} title="No super funds yet" text={canEdit ? "Add the funds your employees belong to." : "The business's funds are listed here."} />
            ))}
        </div>}
        {tab !== "org" && <p className="emp-foot">
          {tab === "freq"
            ? `Showing ${settings.calendars.length} pay ${settings.calendars.length === 1 ? "frequency" : "frequencies"}.`
            : tab === "holidays"
              ? `Showing ${days.length} public holidays in ${place}, ${year}.`
              : tab === "super"
                ? `Showing ${settings.funds.length} super ${settings.funds.length === 1 ? "fund" : "funds"}.`
                : `Showing ${settings.items.length + settings.leave.filter((t) => t.own).length} of your own.`}
        </p>}
      </section>

      {calendar && <CalendarDialog old={calendar === "new" ? null : calendar} run={send} say={say} today={today} onClose={() => setCalendar(null)} />}
      {holiday && <HolidayDialog first={at} places={places} run={send} say={say} today={today} onClose={() => setHoliday(false)} />}
      {group && <GroupDialog old={group === "new" ? null : group} year={+today.slice(0, 4)} run={send} say={say} onClose={() => setGroup(null)} />}
      {leave && <ItemDialog companyId={companyId} old={null} leave={leave} loading={settings.loading} run={send} say={say} onClose={() => setLeave(null)} />}
      {fund && <FundDialog old={fund === "new" ? null : fund} run={send} say={say} onClose={() => setFund(null)} />}
      {leaving && (
        <Ask title="Leave without saving?" text="What you changed on Organisation isn't saved." yes="Leave" onYes={() => (setLeaving(null), go(leaving))} onClose={() => setLeaving(null)} />
      )}
      {item && <ItemDialog companyId={companyId} old={item === "new" ? null : item} run={send} say={say} onClose={() => setItem(null)} />}
      {removing && (
        <Ask
          title={removing.title}
          text={removing.text}
          yes={op.busy ? "Removing…" : "Remove"}
          busy={op.busy}
          error={op.error}
          onYes={() => op.send(removing.op, removing.data, () => setRemoving(null))}
          onClose={() => (op.clear(), setRemoving(null))}
        />
      )}
      {toast}
    </div>
  );
}

interface DialogProps {
  run: SettingOp;
  say: (msg: string) => void;
  onClose: () => void;
}

/** Cancel and Save. */
function Foot({ busy, onClose, onSave, save = "Save" }: { busy: boolean; onClose: () => void; onSave: () => void; save?: string }) {
  return (
    <>
      <button type="button" className="bbtn" disabled={busy} onClick={onClose}>
        Cancel
      </button>
      <button type="button" className="bbtn primary" disabled={busy} onClick={onSave}>
        {busy ? "Saving…" : save}
      </button>
    </>
  );
}

function CalendarDialog({ old, run, say, today, onClose }: DialogProps & { old: Calendar | null; today: string }) {
  const op = useOp(run, say);
  const [v, set] = useState({ name: old?.name ?? "", freq: (old?.freq ?? "") as string, start: old?.start ?? "", pay: old?.pay ?? "" });
  const put = (part: Partial<typeof v>) => set({ ...v, ...part });
  return (
    <Dialog title={old ? `Edit ${old.name}` : "Add pay frequency"} busy={op.busy} onClose={onClose} foot={<Foot busy={op.busy} onClose={onClose} onSave={() => op.send("calendar", { id: old?.id ?? "", ...v }, onClose)} save={old ? "Save" : "Add"} />}>
      <div className="et-form" ref={op.root}>
        <Problem error={op.error} />
        <Pick label="How often" none="Select a pay frequency" options={FREQS} value={v.freq} onChange={(freq) => put({ freq })} error={op.errors.freq} />
        <Text label="Name" optional value={v.name} onChange={(name) => put({ name })} maxLength={40} placeholder={FREQS.find(([k]) => k === v.freq)?.[1] ?? ""} error={op.errors.name} hint="What you call it, for example “Monthly, office staff”" />
        <div className="et-two">
          <Day label="Next pay period starts" value={v.start} onChange={(start) => put({ start })} today={today} error={op.errors.start} />
          <Day label="Next payment date" value={v.pay} onChange={(pay) => put({ pay })} today={today} min={v.start || undefined} error={op.errors.pay} />
        </div>
        {old?.open && <Note>This is the one on the pay run screen. New dates there put an open pay run back in draft.</Note>}
      </div>
    </Dialog>
  );
}

function HolidayDialog({ first, places, run, say, today, onClose }: DialogProps & { first: string; places: readonly (readonly [string, string])[]; today: string }) {
  const op = useOp(run, say);
  const [name, setName] = useState("");
  const [date, setDate] = useState("");
  const [states, setStates] = useState<readonly string[]>([first]);
  return (
    <Dialog title="Add holiday" busy={op.busy} onClose={onClose} foot={<Foot busy={op.busy} onClose={onClose} onSave={() => op.send("holiday", { name, date, states }, onClose)} save="Add" />}>
      <div className="et-form" ref={op.root}>
        <Problem error={op.error} />
        <Text label="Name" value={name} onChange={setName} maxLength={60} placeholder="Show day" error={op.errors.name} />
        <Day label="Date" value={date} onChange={setDate} today={today} error={op.errors.date} />
        <Field label="Who gets it" error={op.errors.states}>
          {(a) => (
            <div className="ps-states" role="group" aria-label="Who gets it" id={a.id}>
              {places.map(([s, name]) => (
                <label key={s}>
                  <input type="checkbox" checked={states.includes(s)} onChange={(e) => setStates(e.target.checked ? [...states, s] : states.filter((x) => x !== s))} />
                  {(AU_STATES as readonly string[]).includes(s) ? s : name}
                </label>
              ))}
            </div>
          )}
        </Field>
      </div>
    </Dialog>
  );
}

/** A holiday group of the firm's own: a name, and (when it is new) a state's holidays to start from. */
function GroupDialog({ old, year, run, say, onClose }: DialogProps & { old: { id: string; name: string } | null; year: number }) {
  const op = useOp(run, say);
  const [name, setName] = useState(old?.name ?? "");
  const [from, setFrom] = useState("");
  return (
    <Dialog title={old ? `Rename ${old.name}` : "Add holiday group"} busy={op.busy} onClose={onClose} foot={<Foot busy={op.busy} onClose={onClose} onSave={() => op.send("group", { id: old?.id ?? "", name, from, year }, onClose)} save={old ? "Save" : "Add"} />}>
      <div className="et-form" ref={op.root}>
        <Problem error={op.error} />
        <Text label="Name" value={name} onChange={setName} maxLength={40} placeholder="Head office" error={op.errors.name} hint="Put employees in it on their Employment tab" />
        {!old && <Pick label="Start with the holidays of" optional none="None" options={AU_STATES.map((s) => [s, STATE_NAME[s]] as const)} value={from} onChange={setFrom} />}
      </div>
    </Dialog>
  );
}

const OTHER_FUND = "other";
function FundDialog({ old, run, say, onClose }: DialogProps & { old: FundRow | null }) {
  const op = useOp(run, say);
  const known = SUPER_FUNDS.find((f) => f.usi === old?.usi && f.name === old?.name);
  const [v, set] = useState({
    smsf: !!old?.smsf, listed: known?.usi ?? (old ? OTHER_FUND : ""), name: old?.name ?? "", abn: old?.abn ?? "", usi: old?.usi ?? "", employer: old?.employer ?? "",
    esa: old?.smsf?.esa ?? "", bname: old?.smsf?.name ?? "", bsb: old?.smsf?.bsb ?? "", account: "",
  });
  const put = (part: Partial<typeof v>) => set({ ...v, ...part });
  const typed = v.smsf || v.listed === OTHER_FUND;
  return (
    <Dialog title={old ? `Edit ${old.name}` : "Add super fund"} busy={op.busy} onClose={onClose} foot={<Foot busy={op.busy} onClose={onClose} onSave={() => op.send("fund", { id: old?.id ?? "", ...v, ...(typed ? { listed: "" } : {}) }, onClose)} save={old ? "Save" : "Add"} />}>
      <div className="et-form" ref={op.root}>
        <Problem error={op.error} />
        <Pick label="Type of fund" options={[["", "Regulated (APRA) fund"], ["y", "Self-managed fund (SMSF)"]]} value={v.smsf ? "y" : ""} disabled={!!old} onChange={(x) => put({ smsf: x === "y" })} />
        {!v.smsf && <Pick label="Super fund" none="Select fund" options={[...SUPER_FUNDS.map((f) => [f.usi, f.name] as const), [OTHER_FUND, "Another fund"] as const]} value={v.listed} onChange={(listed) => put({ listed })} error={v.listed ? undefined : op.errors.name} hint={v.listed && !typed ? `USI ${v.listed}, ABN ${formatAbnDigits(SUPER_FUNDS.find((f) => f.usi === v.listed)?.abn ?? "")}` : undefined} />}
        {typed && (
          <>
            <Text label="Fund name" value={v.name} onChange={(name) => put({ name })} maxLength={80} error={op.errors.name} />
            <div className={v.smsf ? undefined : "et-two"}>
              <Text label="ABN" inputMode="numeric" value={v.abn} onChange={(abn) => put({ abn })} maxLength={20} error={op.errors.abn} />
              {!v.smsf && <Text label="USI" value={v.usi} onChange={(usi) => put({ usi })} maxLength={20} error={op.errors.usi} />}
            </div>
          </>
        )}
        {v.smsf && (
          <>
            <Text label="Electronic service address" value={v.esa} onChange={(esa) => put({ esa })} maxLength={16} error={op.errors.esa} hint="Where the fund gets its contribution messages, like SMSFDATA" />
            <Text label="Bank account name" value={v.bname} onChange={(bname) => put({ bname })} maxLength={60} error={op.errors.bname} />
            <div className="et-two">
              <Text label="BSB" inputMode="numeric" value={v.bsb} onChange={(bsb) => put({ bsb })} maxLength={7} error={op.errors.bsb} />
              <Text label="Account number" inputMode="numeric" value={v.account} onChange={(account) => put({ account })} maxLength={12} lock={!!old?.smsf && !v.account} placeholder={old?.smsf?.account ?? ""} error={op.errors.account} hint={old?.smsf ? "Leave it blank to keep the one on file" : undefined} />
            </div>
          </>
        )}
        {(v.smsf || v.listed) && <Text label="Employer number" optional value={v.employer} onChange={(employer) => put({ employer })} maxLength={30} hint="Your number with the fund, if it gave you one" />}
      </div>
    </Dialog>
  );
}

/** A leave type: the part of the pay item dialog for Leave. */
function LeaveFields({ v, put, own, isAnnual, isSpecial, errors }: { v: { name: string; as: string; hours: string; loading: string; show: boolean }; put: (part: Partial<{ name: string; as: string; hours: string; loading: string; show: boolean }>) => void; own: boolean; isAnnual: boolean; isSpecial: boolean; errors: Record<string, string[]> }) {
  return (
    <>
      {own && (
        <>
          <Text label="Name" value={v.name} onChange={(name) => put({ name })} maxLength={60} error={errors.name} hint="As it shows on payslips" />
          <Pick label="How it is paid" none="Select one" options={LEAVE_AS} value={v.as} onChange={(as) => put({ as })} error={errors.as} />
        </>
      )}
      <Text label="Normal entitlement" optional unit="hours a year" inputMode="decimal" value={v.hours} onChange={(x) => put({ hours: x })} error={errors.hours} hint="For a full-time employee. Assign leave type starts with it." />
      {isAnnual && <Text label="Leave loading" unit="%" inputMode="decimal" value={v.loading} onChange={(loading) => put({ loading })} error={errors.loading} hint="A new figure goes to every employee. One person's own can be changed in their pay run." />}
      {isSpecial ? <Note>Its balance is never on a payslip, by law.</Note> : <Check label="Show the balance on payslips" checked={v.show} onChange={(show) => put({ show })} />}
    </>
  );
}

function ItemDialog({ companyId, old, leave, loading = 17.5, run, say, onClose }: DialogProps & { companyId: string; old: PayItem | null; /** A leave type being changed. */ leave?: LeaveSetting; loading?: number }) {
  const op = useOp(run, say);
  const [l, setL] = useState({ name: leave?.label ?? "", as: (leave?.as ?? "") as string, hours: leave?.hours ? String(leave.hours) : "", loading: String(loading), show: leave?.show ?? true });
  const [v, set] = useState({ kind: (leave ? "leave" : (old?.kind ?? "")) as string, name: old?.name ?? "", how: old?.how ?? ("unit" as PayItem["how"]), rate: old?.rate ? String(old.rate) : "", ote: old?.ote ?? true, tax: old?.tax ?? true, noSuper: old?.noSuper ?? false, noW1: old?.noW1 ?? (old?.kind === "ded" && old.tax), account: old?.account ?? "", as: (old?.kind === "earn" ? earnCategoryOf(old) : "") as string, sub: old?.sub ?? (old?.kind === "earn" && earnCategoryOf(old) === "allow" ? "OD" : "") });
  const put = (part: Partial<typeof v>) => set({ ...v, ...part });
  const category = earnCategory(v.as);
  const ended = +todayIso().slice(0, 4) + (todayIso().slice(5, 7) >= "07" ? 0 : -1);
  return (
    <Dialog title={old || leave ? `Edit ${(old?.name ?? leave?.label ?? "").toString()}` : "Add pay item"} busy={op.busy} onClose={onClose} foot={<Foot busy={op.busy} onClose={onClose} onSave={() => (v.kind === "leave" ? op.send("leave", { key: leave?.key ?? "", ...l }, onClose) : op.send("item", { id: old?.id ?? "", ...v }, onClose))} save={old || leave ? "Save" : "Add"} />}>
      <div className="et-form" ref={op.root}>
        <Problem error={op.error} />
        <Pick label="What it is" none="Select a type" options={[...KINDS.map(([k, , label]) => [k, label] as const), ["leave", "Leave"] as const]} value={v.kind} disabled={!!old || !!leave} onChange={(kind) => put({ kind, tax: kind === "earn" })} error={op.errors.kind} />
        {v.kind === "leave" && <LeaveFields v={l} put={(part) => setL({ ...l, ...part })} own={!leave || leave.own} isAnnual={leave?.key === "al"} isSpecial={leave?.key === "fdv"} errors={op.errors} />}
        {v.kind && v.kind !== "leave" && (
          <>
            <Text label="Name" value={v.name} onChange={(name) => put({ name })} maxLength={60} error={op.errors.name} hint="As it shows on payslips" />
            {v.kind === "earn" && (
              <>
                <Pick label="Earnings category" none="Select a category" options={EARN_CATEGORIES.map((c) => [c.k, c.label] as const)} value={v.as} onChange={(as) => put({ as, sub: "", ote: earnCategory(as)?.ote ?? v.ote })} error={op.errors.as} hint={category?.line ?? "How it is reported to the ATO. Pay for leaving is worked out under End employment."} />
                {v.as === "allow" && <Pick label="Kind of allowance" none="Select one" options={ALLOWANCE_KINDS} value={v.sub} onChange={(sub) => put({ sub })} error={op.errors.sub} />}
                {v.as === "lumpe" && <Pick label="Financial year it was for" none="Select a year" options={Array.from({ length: 10 }, (_, i) => String(ended - i)).map((y) => [y, lumpYearLabel(y)] as const)} value={v.sub} onChange={(sub) => put({ sub })} error={op.errors.sub} />}
                <Pick label="How it is worked out" options={EARN_HOW} value={v.how} onChange={(how) => put({ how: how as PayItem["how"] })} />
                <Text label={v.how === "multiple" ? "Multiple" : v.how === "fixed" ? "Amount" : "Rate"} unit={v.how === "multiple" ? "×" : "$"} inputMode="decimal" value={v.rate} onChange={(rate) => put({ rate })} error={op.errors.rate} />
                <Check label="Subject to PAYG tax" checked={v.tax} onChange={(tax) => put({ tax })} />
                <Check label="Counts for super guarantee" checked={v.ote} onChange={(ote) => put({ ote })} />
              </>
            )}
            {v.kind === "ded" && (
              <>
                <Check label="Reduces PAYG tax" line="Comes off before tax. Only for what the ATO lets be taken from pay before tax." checked={v.tax} onChange={(tax) => put({ tax, noW1: tax })} />
                <Check label="Reduces super guarantee" line="Super isn't worked out on it. Not for salary sacrifice: super is still owed on that." checked={v.noSuper} onChange={(noSuper) => put({ noSuper })} />
                <Check label="Excluded from W1" line="Left out of gross wages (W1) on the activity statement" checked={v.noW1} onChange={(noW1) => put({ noW1 })} />
              </>
            )}
            <AccountField companyId={companyId} label="Account" value={v.account} onChange={(account) => put({ account })} />
          </>
        )}
      </div>
    </Dialog>
  );
}
