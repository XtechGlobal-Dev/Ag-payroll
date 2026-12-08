"use client";

import { useMemo, useState } from "react";
import { dayMonth, monthTitle, payEvents, weekdayDayMonth, type PayEvent, type PayEventKind, type PaySchedule } from "@server/payroll/overview";
import { Duo } from "@/components/ui/duo-icons";

const KIND: Record<PayEventKind, { label: string; cls: string }> = {
  start: { label: "Pay period starts", cls: "ev-start" },
  pay: { label: "Pay day", cls: "ev-pay" },
};
const WEEK = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const AGENDA = 3;

const iso = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10);

/**
 * The Overview's month calendar (the design's "Payroll calendar"): pay period starts and pay days, repeated from
 * the saved pay period at its frequency. Click a day to list what comes from then; the arrows change the month and
 * "Today" comes back. `today` comes from the server so the first draw matches.
 */
export function PayCalendar({ schedule, today }: { schedule: PaySchedule; today: string }) {
  const [view, setView] = useState({ y: +today.slice(0, 4), m: +today.slice(5, 7) - 1 });
  const [sel, setSel] = useState(today);

  const first = new Date(Date.UTC(view.y, view.m, 1));
  const lead = first.getUTCDay();
  const len = new Date(Date.UTC(view.y, view.m + 1, 0)).getUTCDate();
  const monthStart = iso(view.y, view.m, 1);
  const monthEnd = iso(view.y, view.m, len);

  const events = useMemo(() => payEvents(schedule, monthStart, monthEnd), [schedule, monthStart, monthEnd]);
  const byDay = useMemo(() => {
    const map = new Map<string, PayEvent[]>();
    for (const e of events) map.set(e.date, [...(map.get(e.date) ?? []), e]);
    return map;
  }, [events]);
  // what comes up from the chosen day: look a few months ahead so a monthly rhythm still finds three
  const agenda = useMemo(() => {
    const end = new Date(Date.UTC(+sel.slice(0, 4), +sel.slice(5, 7) + 3, 0)).toISOString().slice(0, 10);
    return payEvents(schedule, sel, end).slice(0, AGENDA);
  }, [schedule, sel]);

  const cells = Array.from({ length: Math.ceil((lead + len) / 7) * 7 }, (_, i) => {
    const d = new Date(Date.UTC(view.y, view.m, 1 - lead + i));
    const s = d.toISOString().slice(0, 10);
    return { s, n: d.getUTCDate(), here: d.getUTCMonth() === view.m, ev: d.getUTCMonth() === view.m ? (byDay.get(s) ?? []) : [] };
  });

  const move = (k: number) => {
    const d = new Date(Date.UTC(view.y, view.m + k, 1));
    setView({ y: d.getUTCFullYear(), m: d.getUTCMonth() });
  };
  const pick = (s: string) => {
    setSel(s);
    const y = +s.slice(0, 4);
    const m = +s.slice(5, 7) - 1;
    if (y !== view.y || m !== view.m) setView({ y, m });
  };
  const away = sel !== today || view.y !== +today.slice(0, 4) || view.m !== +today.slice(5, 7) - 1;

  return (
    <section className="ov-card ov-cal" aria-label="Payroll calendar">
      <div className="ov-cal-head">
        <h2>
          <span className="ov-h-ic blue">
            <Duo name="cal" size={20} />
          </span>
          <span aria-live="polite">{monthTitle(view.y, view.m)}</span>
        </h2>
        {away && (
          <button type="button" className="ov-link" onClick={() => pick(today)}>
            Today
          </button>
        )}
        <button type="button" className="ov-icon-btn" onClick={() => move(-1)} aria-label="Previous month">
          <span className="flip">
            <Duo name="next" size={16} stroke={2.4} />
          </span>
        </button>
        <button type="button" className="ov-icon-btn" onClick={() => move(1)} aria-label="Next month">
          <Duo name="next" size={16} stroke={2.4} />
        </button>
      </div>
      <div className="ov-week" aria-hidden="true">
        {WEEK.map((w) => (
          <span key={w}>{w}</span>
        ))}
      </div>
      <div className="ov-days">
        {cells.map((c) => (
          <button
            key={c.s}
            type="button"
            className={`ov-day${c.here ? "" : " out"}${c.s === today ? " today" : ""}${c.s === sel ? " sel" : ""}`}
            aria-pressed={c.s === sel}
            aria-label={`${weekdayDayMonth(c.s)}${c.s === today ? ", today" : ""}${c.ev.map((e) => `, ${KIND[e.kind].label}`).join("")}`}
            onClick={() => pick(c.s)}
          >
            {c.n}
            <span className="ov-dots" aria-hidden="true">
              {c.ev.map((e) => (
                <i key={e.kind} className={KIND[e.kind].cls} />
              ))}
            </span>
          </button>
        ))}
      </div>
      <div className="ov-legend">
        {(Object.keys(KIND) as PayEventKind[]).map((k) => (
          <span key={k}>
            <i className={KIND[k].cls} aria-hidden="true" />
            {KIND[k].label}
          </span>
        ))}
      </div>
      <div className="ov-agenda">
        <h3>{sel === today ? "Coming up" : `From ${weekdayDayMonth(sel)}`}</h3>
        {agenda.length ? (
          <ul>
            {agenda.map((e) => (
              <li key={e.kind + e.date}>
                <i className={KIND[e.kind].cls} aria-hidden="true" />
                <b>{dayMonth(e.date)}</b>
                <span>{KIND[e.kind].label}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">Nothing set after this date.</p>
        )}
      </div>
    </section>
  );
}
