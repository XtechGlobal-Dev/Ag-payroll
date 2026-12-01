/**
 * Small, dependency-free charts for the dashboards (HTML/SVG, CSS-only hover tips).
 * Colours come from CSS variables (--series-1…4), validated as a set for colour-blind separation.
 * Values and labels always use text colours, never the series colour.
 */
import { money, PAY_PARTS, type EmployeeSummary, type PayPart, type StepState } from "@server/payroll";

const SERIES: Record<PayPart, string> = { ordinary: "var(--series-1)", penalty: "var(--series-2)", overtime: "var(--series-3)", other: "var(--series-4)" };

/** Legend that doubles as the totals table (the colours alone never carry the numbers). */
export function EarningsLegend({ totals }: { totals: Record<PayPart, number> }) {
  return (
    <ul className="viz-legend">
      {PAY_PARTS.map((p) => (
        <li key={p.key} title={p.hint}>
          <i style={{ background: SERIES[p.key] }} />
          {p.label}
          <b className="num">{money(totals[p.key], 0)}</b>
        </li>
      ))}
    </ul>
  );
}

/** One stacked bar per employee: ordinary | penalty | overtime | leave & other. Hover or focus a segment for its value. */
export function EarningsChart({ employees }: { employees: EmployeeSummary[] }) {
  const max = Math.max(1, ...employees.map((e) => e.gross));
  if (!employees.length) return <p className="muted small">No employees in this run yet.</p>;
  return (
    <div className="viz-bars" role="img" aria-label={`Gross pay by employee: ${employees.map((e) => `${e.name} ${money(e.gross)}`).join(", ")}`}>
      {employees.map((e) => (
        <div className="viz-row" key={e.id}>
          <span className="viz-name">{e.name}</span>
          <span className="viz-track">
            {PAY_PARTS.filter((p) => e.parts[p.key] > 0).map((p) => (
              <span key={p.key} className="viz-seg" tabIndex={0} style={{ width: `${(e.parts[p.key] / max) * 100}%`, background: SERIES[p.key] }}>
                <span className="viz-tip" role="tooltip">
                  <b>{e.name}</b>
                  {p.label}: {money(e.parts[p.key])}
                </span>
              </span>
            ))}
          </span>
          <span className="viz-val num">{money(e.gross, 0)}</span>
        </div>
      ))}
    </div>
  );
}

/** Dot-matrix mini chart for a stat tile: one column per item, height = value. */
export function DotColumns({ items, color, rows = 6, format }: { items: { label: string; value: number }[]; color: string; rows?: number; format: (v: number) => string }) {
  const max = Math.max(...items.map((i) => i.value), 0);
  return (
    <span className="dots" aria-hidden="true" style={{ ["--dot" as string]: color }}>
      {items.map((it) => {
        const on = max > 0 ? Math.max(it.value > 0 ? 1 : 0, Math.round((it.value / max) * rows)) : 0;
        return (
          <span className="dots-col" key={it.label} title={`${it.label}: ${format(it.value)}`}>
            {Array.from({ length: rows }, (_, r) => (
              <i key={r} className={rows - r <= on ? "on" : undefined} />
            ))}
          </span>
        );
      })}
    </span>
  );
}

/** Ring gauge for a 0–100 score. */
export function Ring({ value, label }: { value: number; label: string }) {
  const r = 34;
  const len = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(100, value));
  return (
    <svg className="ring" viewBox="0 0 84 84" role="img" aria-label={`${label}: ${v} out of 100`}>
      <circle cx="42" cy="42" r={r} className="ring-track" />
      <circle cx="42" cy="42" r={r} className="ring-fill" strokeDasharray={`${(v / 100) * len} ${len}`} transform="rotate(-90 42 42)" />
    </svg>
  );
}

/** The seven wizard steps as dots: done, check, to do (with a text count beside it). */
export function StepDots({ steps }: { steps: StepState[] }) {
  return (
    <span className="stepdots" aria-hidden="true">
      {steps.map((s, i) => (
        <i key={i} className={s} />
      ))}
    </span>
  );
}

/** 100% bar split by status, e.g. companies active / invited / expired. Labels sit in the legend beside it. */
export function SplitBar({ parts }: { parts: { label: string; value: number; tone: "ok" | "info" | "warn" | "bad" }[] }) {
  const total = parts.reduce((s, p) => s + p.value, 0);
  return (
    <div className="split">
      <span className="split-bar" role="img" aria-label={parts.map((p) => `${p.label} ${p.value}`).join(", ")}>
        {total === 0 ? <i className="empty" style={{ width: "100%" }} /> : parts.filter((p) => p.value > 0).map((p) => <i key={p.label} className={p.tone} style={{ width: `${(p.value / total) * 100}%` }} />)}
      </span>
      <ul className="viz-legend">
        {parts.map((p) => (
          <li key={p.label}>
            <i className={`tone-${p.tone}`} />
            {p.label}
            <b className="num">{p.value}</b>
          </li>
        ))}
      </ul>
    </div>
  );
}
