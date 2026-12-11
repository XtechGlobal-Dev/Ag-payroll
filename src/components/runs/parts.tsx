"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { dayMonthYear } from "@server/payroll";
import { useMenu } from "@/components/employees/NewEmployeeButton";
import { ARROW_LEFT, CHEVRON, Svg } from "@/components/employees/PersonalFields";
import { Duo, type DuoName } from "@/components/ui/duo-icons";

/** What the pay run and payslip pages are made of (2026-12-11: their layout is Xero's, the look is ours). */

/** The back button, the way here ("Pay employees › Week ending 28 Nov 2026") and the page's name. */
export function RunHead({ back, crumbs, title, children }: { back: { href?: string; label: string; go?: () => void }; crumbs: readonly { text: string; href?: string; go?: () => void }[]; title: string; children?: ReactNode }) {
  return (
    <header className="inv2-head prx-head">
      {back.go ? (
        <button type="button" className="edt-back" aria-label={back.label} onClick={back.go}>
          <Svg d={ARROW_LEFT} size={18} />
        </button>
      ) : (
        <Link href={back.href ?? "/"} className="edt-back" aria-label={back.label}>
          <Svg d={ARROW_LEFT} size={18} />
        </Link>
      )}
      <div className="edt-top-text">
        <nav className="edt-crumbs" aria-label="Breadcrumb">
          {crumbs.map((c, i) => (
            <span key={i}>
              {i > 0 && <i aria-hidden="true">›</i>}
              {c.go ? (
                <button type="button" onClick={c.go}>
                  {c.text}
                </button>
              ) : c.href ? (
                <Link href={c.href}>{c.text}</Link>
              ) : (
                c.text
              )}
            </span>
          ))}
        </nav>
        <h2>{title}</h2>
      </div>
      {children && <div className="ts-pills">{children}</div>}
    </header>
  );
}

/** The figures across the top, a box each. */
export function RunTiles({ label, items }: { label: string; items: readonly (readonly [name: string, figure: ReactNode, line?: string])[] }) {
  return (
    <dl className={`prx-tiles n${items.length}`} aria-label={label}>
      {items.map(([name, figure, line]) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd className="num">{figure}</dd>
          {line && <dd className="l">{line}</dd>}
        </div>
      ))}
    </dl>
  );
}

export interface MenuItem {
  text: string;
  line?: string;
  go: () => void;
  /** Why it can't be pressed. */
  off?: string;
}
/** A button with a menu. `up` opens it over the button (the bar at the foot of the window). */
export function MenuButton({ label, icon, items, className = "bbtn", up, left, disabled }: { label: string; icon?: DuoName; items: readonly MenuItem[]; className?: string; up?: boolean; left?: boolean; disabled?: boolean }) {
  const menu = useMenu();
  return (
    <div className={`emp-head-menu prx-menu${up ? " up" : ""}${left ? " left" : ""}`} ref={menu.wrap}>
      <button ref={menu.button} type="button" className={className} disabled={disabled} aria-haspopup="menu" aria-expanded={menu.open} onClick={() => menu.setOpen(!menu.open)}>
        {icon && <Duo name={icon} size={16} line stroke={icon === "plus" ? 2.2 : undefined} />}
        {label}
        <Svg d={CHEVRON} size={14} />
      </button>
      {menu.open && (
        <div ref={menu.list} className={`ov-menu emp-opts${items.some((x) => x.line) ? "" : " slim"}`} role="menu">
          {items.map((x) => (
            <button key={x.text} type="button" role="menuitem" className="emp-opt" aria-disabled={x.off ? true : undefined} onClick={() => !x.off && (menu.setOpen(false), x.go())}>
              <b>{x.text}</b>
              {(x.off ?? x.line) && <small>{x.off ?? x.line}</small>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** The bar that stays at the window's foot: one thing on the left, the rest on the right. */
export function RunBar({ left, children }: { left?: ReactNode; children: ReactNode }) {
  return (
    <div className="edt-card inv2-foot prx-bar">
      {left}
      <span className="grow" />
      {children}
    </div>
  );
}

/** One part of a payslip: its icon and name, its lines, and what they come to. */
export function SlipCard({ icon, title, total, cols, children, add }: { icon: DuoName; title: string; total?: string; /** The heads of the figures' columns. */ cols?: readonly string[]; children: ReactNode; /** The way to add a line, at the foot. */ add?: ReactNode }) {
  return (
    <section className="edt-card prx-card" aria-label={title}>
      <header>
        <h3>
          <Duo name={icon} size={18} line />
          {title}
        </h3>
      </header>
      {cols && (
        <div className="prx-line prx-cols" aria-hidden="true">
          <span />
          {cols.map((c) => (
            <span key={c}>{c}</span>
          ))}
          <span />
        </div>
      )}
      {children}
      {(add || total !== undefined) && (
        <footer>
          {add}
          {total !== undefined && (
            <p>
              <span>Total</span>
              <b className="num">{total}</b>
            </p>
          )}
        </footer>
      )}
    </section>
  );
}

/** One line of a part: its name (and a line under it), up to three figures, and what can be done with it. */
export function SlipLine({ name, note, hours, rate, total, end, off }: { name: ReactNode; note?: ReactNode; hours?: ReactNode; rate?: ReactNode; total: ReactNode; end?: ReactNode; /** Left out of this pay. */ off?: boolean }) {
  return (
    <div className={`prx-line${off ? " off" : ""}${hours === undefined && rate === undefined ? " two" : ""}`}>
      <span className="prx-name">
        <b>{name}</b>
        {note && <small>{note}</small>}
      </span>
      {(hours !== undefined || rate !== undefined) && (
        <>
          <span className="num">{hours}</span>
          <span className="num">{rate}</span>
        </>
      )}
      <span className="num prx-amt">{total}</span>
      <span className="prx-end">{end}</span>
    </div>
  );
}

/** "None" under a part with no lines. */
export const SlipNone = ({ children }: { children: ReactNode }) => <p className="prx-none">{children}</p>;

/** "No employee group" reads better as a dash in a table. */
export const dash = (v: string): string => v || "–";

/** A date as yyyy-mm-dd; "" for none. */
export const isoDay = (d: Date | null): string => (d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}` : "");

/** A moment as it is read in Australia, wherever the page is drawn: "28 Nov 2026, 3:05 pm". */
export function whenText(at: string, time = true): string {
  const d = new Date(at);
  if (Number.isNaN(d.getTime())) return "";
  const day = dayMonthYear(d.toLocaleDateString("en-CA", { timeZone: "Australia/Sydney" }));
  if (!time) return day;
  const [h, m] = d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Australia/Sydney" }).split(":");
  return `${day}, ${+h % 12 || 12}:${m} ${+h < 12 ? "am" : "pm"}`;
}
