"use client";

import type { ReactNode } from "react";
import { HOUR_TYPES, hours, leaveAdjustment, money, visibleTypes, type Check, type Computation, type Employee, type HourType, type LineKey } from "@server/payroll";
import { stripeClass, SuperBadge } from "@/components/ui/badges";
import { NumberInput } from "@/components/ui/NumberInput";
import { usePayroll } from "@/state/PayrollProvider";
import { addLine, removeLine, setHours, setLeaveHours } from "@/state/transitions";

/** Card used by wizard steps 1–6. */
export function PageCard({ n, title, intro, children }: { n: number; title: string; intro: ReactNode; children: ReactNode }) {
  return (
    <div className="card">
      <div className="card-body">
        <div className="page-title" style={{ marginBottom: 16 }}>
          <div>
            <h2>
              Step {n} · {title}
            </h2>
            <p>{intro}</p>
          </div>
        </div>
        {children}
      </div>
    </div>
  );
}

export const CheckMessages = ({ checks }: { checks: Check[] }) => (
  <>
    {checks.map((x, i) => (
      <div key={i} className={`msg ${x.t}`}>
        {x.t === "ok" ? "✓ " : x.t === "info" ? "" : "! "}
        {x.m}
      </div>
    ))}
  </>
);

export function HoursCheck({ c }: { c: Computation }) {
  return (
    <>
      <h4>Ordinary hours check</h4>
      <div className="row"><span>Worked ordinary hours</span><b>{hours(c.ordW)} hrs</b></div>
      <div className="row"><span>Paid leave hours</span><b>{hours(c.paidL)} hrs</b></div>
      <div className="row"><span>Unpaid leave hours</span><b>{hours(c.unpaidH)} hrs</b></div>
      {!c.cas && (
        <div className="row">
          <span>
            Total vs expected
            <div className="f">{hours(c.ordW)} + {hours(c.paidL)} + {hours(c.unpaidH)}</div>
          </span>
          <b>{hours(c.counted)} / {hours(c.expected ?? 0)}</b>
        </div>
      )}
      <div className="row"><span>Overtime (on top)</span><b>{hours(c.otH)} hrs</b></div>
      <CheckMessages checks={c.checks} />
    </>
  );
}

/**
 * Highlighted rule: leave comes out of worked hours (Payroll addition). Shown on the Leave step always and on
 * the Timesheet step when there is leave, with the live sum so the lower worked hours never look like a mistake.
 */
export function LeaveRule({ c, where }: { c: Computation; where: "leave" | "timesheet" }) {
  const leaveH = c.paidL + c.unpaidH;
  if (c.cas) {
    return where === "leave" ? (
      <div className="leave-rule">
        <span className="leave-rule-ic" aria-hidden="true">i</span>
        <div>
          <b>Casual: leave doesn&apos;t change worked hours.</b>
          <span>Casuals have no set ordinary hours, so the hours worked in step 5 stay as entered.</span>
        </div>
      </div>
    ) : null;
  }
  if (where === "timesheet" && leaveH <= 0) return null;
  const exp = c.expected ?? 0;
  const total = c.ordW + leaveH;
  return (
    <div className={`leave-rule${Math.abs(total - exp) < 0.01 ? " ok" : ""}`} role="note">
      <span className="leave-rule-ic" aria-hidden="true">↔</span>
      <div>
        <b>{where === "leave" ? "Leave hours are taken out of worked hours." : `${hours(leaveH)} hrs are on leave this period (step 6).`}</b>
        <span>
          {where === "leave"
            ? `A leave day replaces a work day. When you add leave here, the same hours come off Weekday ordinary in step 5, as far as the period would go over its ${hours(exp)} ordinary hours.`
            : "They were taken out of the worked hours here, so these hours plus the leave make up the period."}{" "}
          <b className="num">
            Worked {hours(c.ordW)} + leave {hours(leaveH)} = {hours(total)} of {hours(exp)} hrs
          </b>
        </span>
      </div>
    </div>
  );
}

/** Sets a line's hours; on a leave line, weekday ordinary hours move so the period does not double-count the day. */
export function useSetHours(e: Employee): (t: HourType, v: number, remove?: boolean) => void {
  const { state, update, showToast } = usePayroll();
  return (t, v, remove = false) => {
    if (t.sec !== "leave") {
      update((d) => (remove ? removeLine(d, t.k) : setHours(d, t.k, v)));
      return;
    }
    // The state update works the adjustment out itself; this copy is only for the message.
    const adj = leaveAdjustment(e, state.settings, t.k, remove ? 0 : v);
    update((d) => setLeaveHours(d, t.k, v, remove));
    if (adj) {
      showToast(
        `Weekday ordinary ${adj.to < adj.from ? "reduced" : "put back"} from ${hours(adj.from)} to ${hours(adj.to)} hrs, so ${t.l.toLowerCase()} isn't counted twice (${hours(adj.expected)} ordinary hrs this period).`,
      );
    }
  };
}

/** One earnings or leave line: rate, hours input, amount, super badge, remove. */
export function LineRow({ e, c, t }: { e: Employee; c: Computation; t: HourType }) {
  const setHrs = useSetHours(e);
  const L = c.lines.find((z) => z.k === t.k)!;
  const setLine = (v: number, remove = false) => setHrs(t, v, remove);

  return (
    <tr className={`line ${stripeClass(L)}`}>
      <td className="lab">
        <b>{t.l}</b>
        <small>{t.h}</small>
      </td>
      <td className="r num">
        {L.pct ? (
          <>
            {money(L.rate)} <span className="muted small">{L.pct}%</span>
          </>
        ) : (
          <span className="muted">$0.00</span>
        )}
      </td>
      <td className="r">
        <NumberInput
          className="input input-sm num"
          min={0}
          step={0.25}
          id={`h-${t.k}`}
          value={e.hrs[t.k] || 0}
          aria-label={`${t.l} hours`}
          onValue={(v) => setLine(v)}
        />
      </td>
      <td className="r num"><strong>{money(L.amt)}</strong></td>
      <td><SuperBadge line={L} /></td>
      <td className="r">
        <button className="icon-btn" type="button" title="Remove line" aria-label={`Remove ${t.l}`} onClick={() => setLine(0, true)}>
          ✕
        </button>
      </td>
    </tr>
  );
}

/** "+ Add earnings/leave line…" picker for the lines the employee doesn't have yet. */
export function AddLineRow({ e, sec }: { e: Employee; sec: "earn" | "leave" }) {
  const { update, focusAfter } = usePayroll();
  const visible = new Set(visibleTypes(e).map((t) => t.k));
  const cas = e.type === "cas";
  const avail = HOUR_TYPES.filter((t) => t.sec === sec && !visible.has(t.k) && !(cas && t.cas === "no"));
  if (!avail.length) return null;
  const groups = [...new Set(avail.map((t) => t.grp))];
  const what = sec === "earn" ? "earnings" : "leave";
  return (
    <tr className="addrow">
      <td colSpan={6}>
        <select
          className="input input-sm"
          id={`add-${sec}`}
          aria-label={`Add ${what} line`}
          value=""
          onChange={(ev) => {
            const k = ev.target.value as LineKey;
            if (!k) return;
            update((d) => addLine(d, k));
            focusAfter(`h-${k}`, true);
          }}
        >
          <option value="">+ Add {what} line…</option>
          {groups.map((g) => (
            <optgroup key={g} label={g}>
              {avail
                .filter((t) => t.grp === g)
                .map((t) => (
                  <option key={t.k} value={t.k}>
                    {t.l}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
        {cas && sec === "leave" && (
          <>
            {" "}
            <span className="field-hint">Casuals don&apos;t get paid annual or personal leave, or paid public holidays they don&apos;t work.</span>
          </>
        )}
      </td>
    </tr>
  );
}
