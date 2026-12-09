"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { addDays, addMonths, clampDay, dayOf, isDayText, MONTH_NAMES, monthGrid, readDay, showDay, weekdayOf } from "@/lib/day-text";

/**
 * The app's date field (user request 2026-12-09: every calendar is this one, not the browser's own). A text box
 * that takes a date typed day first (`13/07/1994`; see `readDay`), and a calendar that opens under it: the month's
 * days, with the month and the year as two buttons that open a list of months and a page of years, so a date of
 * birth is a few clicks away. Today and Clear sit at its foot.
 *
 * The value is `yyyy-mm-dd`, or "" for no date. Pass `value` and `onChange` to control it, or `defaultValue` to
 * let it keep its own. With `name` it sits in a form: a hidden input carries the day, or the text as typed when
 * that isn't a day, so the server's check can refuse it and say why.
 *
 * Keys: in the box, the down arrow opens the calendar and Escape closes it. In the calendar, the arrows move by a
 * day or a week, Page Up / Page Down by a month (with Shift, a year), Home / End to the week's ends; Enter chooses.
 */
export function DatePicker({
  id,
  name,
  value,
  defaultValue = "",
  onChange,
  min,
  max,
  today,
  className = "inv-input",
  invalid = false,
  describedBy,
  label,
  disabled = false,
  placeholder = "dd/mm/yyyy",
}: {
  id?: string;
  name?: string;
  /** `yyyy-mm-dd` or "". Leave it out (and use `defaultValue`) for a field that keeps its own value. */
  value?: string;
  defaultValue?: string;
  onChange?: (day: string) => void;
  /** The first and last days that can be chosen, `yyyy-mm-dd`. */
  min?: string;
  max?: string;
  /** `yyyy-mm-dd` from the server; without it the browser's own date is read when the calendar opens. */
  today?: string;
  /** The text box's class (`inv-input` on redesigned screens, `input` on the pay run screen). */
  className?: string;
  invalid?: boolean;
  describedBy?: string;
  /** The box's name for screen readers, where no `<label>` points at it (a cell of the import's table). */
  label?: string;
  disabled?: boolean;
  placeholder?: string;
}) {
  const controlled = value !== undefined;
  const [inner, setInner] = useState(defaultValue);
  const val = controlled ? value : inner;
  // what the box shows: the day, day first; or what was typed, while that isn't a day
  const [text, setText] = useState(() => showDay(val) || val);
  const [mode, setMode] = useState<Mode | null>(null);
  const [view, setView] = useState({ y: 2000, m: 0 });
  const [page, setPage] = useState(2000);
  const [cursor, setCursor] = useState("");
  const [grab, setGrab] = useState(false);
  const [now, setNow] = useState(today ?? "");
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const wrap = useRef<HTMLSpanElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const known = useRef(val);
  const open = mode !== null;

  // a value set from outside (a form put back, another field) replaces what the box shows
  useEffect(() => {
    if (val === known.current) return;
    known.current = val;
    setText(showDay(val) || val);
  }, [val]);

  const commit = (day: string) => {
    if (day === known.current) return;
    known.current = day;
    if (!controlled) setInner(day);
    onChange?.(day);
  };
  const allowed = (day: string) => (!min || day >= min) && (!max || day <= max);
  const monthOff = (y: number, m: number) => (!!min && dayOf(y, m + 1, 0) < min) || (!!max && dayOf(y, m, 1) > max);
  const yearOff = (y: number) => (!!min && `${y}-12-31` < min) || (!!max && `${y}-01-01` > max);

  const show = (focusCalendar: boolean) => {
    const t = today ?? localToday();
    const start = clampDay(isDayText(val) ? val : t, min, max);
    setNow(t);
    setView(monthOf(start));
    setCursor(start);
    setGrab(focusCalendar);
    setPos(null);
    setMode("days");
  };
  const hide = (refocus: boolean) => {
    setMode(null);
    if (refocus) input.current?.focus();
  };
  const choose = (day: string) => {
    setText(showDay(day));
    commit(day);
    hide(true);
  };

  // under the box, or over it when there is more room there; it follows the box when the page scrolls
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const box = wrap.current?.getBoundingClientRect();
      const card = pop.current;
      if (!box || !card) return;
      const below = window.innerHeight - box.bottom;
      const over = below < card.offsetHeight + 12 && box.top > below;
      setPos({
        // on a short window it stays whole on the screen, even if that covers the box
        top: Math.max(8, Math.min(over ? box.top - card.offsetHeight - 6 : box.bottom + 6, window.innerHeight - card.offsetHeight - 8)),
        left: Math.max(8, Math.min(box.left, window.innerWidth - card.offsetWidth - 8)),
      });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open]);

  // a press anywhere else closes it
  useEffect(() => {
    if (!open) return;
    const onDown = (ev: PointerEvent) => {
      const at = ev.target as Node;
      if (!wrap.current?.contains(at) && !pop.current?.contains(at)) setMode(null);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  // the keyboard's place in the calendar: the day the arrows moved to, or the open list's current choice
  useEffect(() => {
    if (!mode || !grab || !pos) return;
    pop.current?.querySelector<HTMLElement>(mode === "days" ? `[data-day="${cursor}"]` : "[data-at]")?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `pos` only matters the first time (the card is hidden until placed)
  }, [mode, grab, cursor, pos !== null]);

  const onType = (typed: string) => {
    setText(typed);
    const day = readDay(typed);
    if (day === null) return;
    commit(day);
    if (day && open) {
      setView(monthOf(day));
      setCursor(clampDay(day, min, max));
    }
  };
  const onLeaveBox = () => {
    const day = readDay(text);
    if (day) setText(showDay(day));
    // outside a form there is no check to say what was wrong, so text that isn't a day goes back to the last day
    else if (day === null && !name) setText(showDay(val));
  };

  const onDaysKey = (ev: React.KeyboardEvent) => {
    const from = (ev.target as HTMLElement).dataset?.day ?? cursor;
    if (!isDayText(from)) return;
    const to =
      ev.key === "ArrowLeft"
        ? addDays(from, -1)
        : ev.key === "ArrowRight"
          ? addDays(from, 1)
          : ev.key === "ArrowUp"
            ? addDays(from, -7)
            : ev.key === "ArrowDown"
              ? addDays(from, 7)
              : ev.key === "PageUp"
                ? addMonths(from, ev.shiftKey ? -12 : -1)
                : ev.key === "PageDown"
                  ? addMonths(from, ev.shiftKey ? 12 : 1)
                  : ev.key === "Home"
                    ? addDays(from, -weekdayOf(from))
                    : ev.key === "End"
                      ? addDays(from, 6 - weekdayOf(from))
                      : "";
    if (!to) return;
    ev.preventDefault();
    const day = clampDay(to, min, max);
    setCursor(day);
    setView(monthOf(day));
    setGrab(true);
  };
  const onCardKey = (ev: React.KeyboardEvent) => {
    if (ev.key === "Escape") {
      // the calendar closes, not the dialog it may be in
      ev.stopPropagation();
      hide(true);
      return;
    }
    if (ev.key !== "Tab") return;
    // Tab stays inside the calendar until a day is chosen or Escape closes it
    const stops = [...(pop.current?.querySelectorAll<HTMLElement>("button:not(:disabled):not([tabindex='-1'])") ?? [])];
    if (!stops.length) return;
    ev.preventDefault();
    const at = stops.indexOf(document.activeElement as HTMLElement);
    stops[(at + (ev.shiftKey ? -1 : 1) + stops.length) % stops.length]?.focus();
  };

  const step = (k: number) => {
    if (mode === "years") setPage(page + k * YEARS);
    else if (mode === "months") setView({ y: view.y + k, m: view.m });
    else setView(monthOf(dayOf(view.y, view.m + k, 1)));
  };
  const stepOff = (k: number) =>
    mode === "years" ? (k < 0 ? yearOff(page - 1) : yearOff(page + YEARS)) : mode === "months" ? yearOff(view.y + k) : monthOff(...ym(dayOf(view.y, view.m + k, 1)));

  const days = mode === "days" ? monthGrid(view.y, view.m) : [];
  // the one day Tab lands on: where the arrows are, or the month's first day when that is another month
  const tabDay = days.some((c) => c.day === cursor) ? cursor : (days.find((c) => c.here && allowed(c.day))?.day ?? "");
  const period = mode === "years" ? "years" : mode === "months" ? "year" : "month";

  return (
    <span
      className="dp"
      ref={wrap}
      onBlur={(ev) => {
        const to = ev.relatedTarget as Node | null;
        if (open && to && !wrap.current?.contains(to) && !pop.current?.contains(to)) setMode(null);
      }}
    >
      <input
        ref={input}
        id={id}
        type="text"
        inputMode="numeric"
        className={`${className} dp-input${invalid ? " invalid" : ""}`}
        value={text}
        placeholder={placeholder}
        disabled={disabled}
        autoComplete="off"
        aria-invalid={invalid ? true : undefined}
        aria-describedby={describedBy}
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        onChange={(ev) => onType(ev.target.value)}
        onBlur={onLeaveBox}
        onClick={() => !open && show(false)}
        onKeyDown={(ev) => {
          if (ev.key === "ArrowDown") {
            ev.preventDefault();
            if (open) setGrab(true);
            else show(true);
          } else if (open && (ev.key === "Escape" || ev.key === "Enter")) {
            // Escape and Enter close the calendar first; they don't close a dialog or send the form
            ev.preventDefault();
            ev.stopPropagation();
            onLeaveBox();
            setMode(null);
          }
        }}
      />
      <button type="button" className="dp-btn" disabled={disabled} aria-label={isDayText(val) ? `Change date, ${spoken(val)}` : "Choose date"} aria-haspopup="dialog" aria-expanded={open} onClick={() => (open ? hide(false) : show(true))}>
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3.5" y="5" width="17" height="15.5" rx="3" />
          <path d="M3.5 10h17M8 3v4M16 3v4" />
        </svg>
      </button>
      {name && <input type="hidden" name={name} value={readDay(text) ?? text.trim()} />}

      {open &&
        createPortal(
          <div
            ref={pop}
            className="dp-pop"
            role="dialog"
            aria-label="Choose date"
            style={pos ? { top: pos.top, left: pos.left } : { top: 0, left: 0, visibility: "hidden" }}
            onKeyDown={onCardKey}
            // a press inside never takes the focus from the box, so typing and clicking mix
            onMouseDown={(ev) => ev.preventDefault()}
          >
            <div className="dp-head">
              <div className="dp-title" aria-live="polite">
                {mode === "days" && (
                  <button type="button" className="dp-chip" onClick={() => (setMode("months"), setGrab(true))}>
                    {MONTH_NAMES[view.m]}
                    <Caret />
                  </button>
                )}
                {mode === "years" ? (
                  <span className="dp-range num">
                    {page} – {page + YEARS - 1}
                  </span>
                ) : (
                  <button type="button" className="dp-chip num" onClick={() => (setPage(pageOf(view.y, min, max)), setMode("years"), setGrab(true))}>
                    {view.y}
                    <Caret />
                  </button>
                )}
              </div>
              <button type="button" className="dp-nav" aria-label={`Previous ${period}`} disabled={stepOff(-1)} onClick={() => step(-1)}>
                <Arrow d="M15 6l-6 6 6 6" />
              </button>
              <button type="button" className="dp-nav" aria-label={`Next ${period}`} disabled={stepOff(1)} onClick={() => step(1)}>
                <Arrow d="M9 6l6 6-6 6" />
              </button>
            </div>

            <div className="dp-body">
              {mode === "days" && (
                <>
                  <div className="dp-week" aria-hidden="true">
                    {WEEK.map((w) => (
                      <span key={w}>{w.slice(0, 2)}</span>
                    ))}
                  </div>
                  <div className="dp-days" role="group" aria-label={`${MONTH_NAMES[view.m]} ${view.y}`} onKeyDown={onDaysKey}>
                    {days.map((c) => (
                      <button
                        key={c.day}
                        type="button"
                        data-day={c.day}
                        className={`dp-day num${c.here ? "" : " out"}${c.day === now ? " today" : ""}${c.day === val ? " sel" : ""}`}
                        tabIndex={c.day === tabDay ? 0 : -1}
                        disabled={!allowed(c.day)}
                        aria-label={`${spoken(c.day)}${c.day === now ? ", today" : ""}`}
                        aria-pressed={c.day === val}
                        aria-current={c.day === now ? "date" : undefined}
                        onClick={() => choose(c.day)}
                      >
                        {c.n}
                      </button>
                    ))}
                  </div>
                </>
              )}
              {mode === "months" && (
                <div className="dp-grid months" role="group" aria-label={`Months of ${view.y}`}>
                  {MONTH_NAMES.map((month, m) => (
                    <button
                      key={month}
                      type="button"
                      className={`dp-cell${isDayText(val) && +val.slice(0, 4) === view.y && +val.slice(5, 7) - 1 === m ? " sel" : ""}${now.slice(0, 7) === dayOf(view.y, m, 1).slice(0, 7) ? " today" : ""}`}
                      data-at={m === view.m ? "" : undefined}
                      disabled={monthOff(view.y, m)}
                      aria-label={`${month} ${view.y}`}
                      onClick={() => (setView({ y: view.y, m }), setMode("days"))}
                    >
                      {month.slice(0, 3)}
                    </button>
                  ))}
                </div>
              )}
              {mode === "years" && (
                <div className="dp-grid years" role="group" aria-label={`Years ${page} to ${page + YEARS - 1}`}>
                  {Array.from({ length: YEARS }, (_, i) => page + i).map((y) => (
                    <button
                      key={y}
                      type="button"
                      className={`dp-cell num${isDayText(val) && +val.slice(0, 4) === y ? " sel" : ""}${+now.slice(0, 4) === y ? " today" : ""}`}
                      data-at={y === view.y ? "" : undefined}
                      disabled={yearOff(y)}
                      onClick={() => (setView({ y, m: view.m }), setMode("months"))}
                    >
                      {y}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="dp-foot">
              <button
                type="button"
                className="dp-link quiet"
                disabled={!text}
                onClick={() => {
                  setText("");
                  commit("");
                  hide(true);
                }}
              >
                Clear
              </button>
              <button type="button" className="dp-link" disabled={!now || !allowed(now)} onClick={() => choose(now)}>
                Today
              </button>
            </div>
          </div>,
          document.body,
        )}
    </span>
  );
}

type Mode = "days" | "months" | "years";

const WEEK = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
/** Years on one page of the year list (4 across, 5 down). */
const YEARS = 20;

const ym = (day: string): [number, number] => [+day.slice(0, 4), +day.slice(5, 7) - 1];
const monthOf = (day: string) => ({ y: ym(day)[0], m: ym(day)[1] });
/**
 * The first year of the page of years that holds `y`. The pages line up with the range's end, so a field that stops
 * at today (a date of birth) opens on twenty years that can all be chosen, not on a page of years to come.
 */
function pageOf(y: number, min?: string, max?: string): number {
  const from = max ? (+max.slice(0, 4) + 1) % YEARS : min ? +min.slice(0, 4) % YEARS : 0;
  return Math.floor((y - from) / YEARS) * YEARS + from;
}
/** "Monday 13 July 1994", for screen readers. */
const spoken = (day: string) => `${WEEK[weekdayOf(day)]} ${+day.slice(8)} ${MONTH_NAMES[+day.slice(5, 7) - 1]} ${day.slice(0, 4)}`;

/** The browser's own date, for a field that wasn't given the server's. */
function localToday(): string {
  const d = new Date();
  return dayOf(d.getFullYear(), d.getMonth(), d.getDate());
}

const Caret = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M6 9l6 6 6-6" />
  </svg>
);
const Arrow = ({ d }: { d: string }) => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);
