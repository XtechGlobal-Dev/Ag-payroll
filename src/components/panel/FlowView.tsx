import type { ReactNode } from "react";
import {
  doneCount,
  EMPLOYMENT_TYPE_NAME,
  hours,
  maskTfn,
  money,
  r2,
  STEP_COUNT,
  stepStates,
  sumAmounts,
  tfnCheck,
  WIZARD_STEPS,
  type Computation,
  type Employee,
  type PayLine,
  type PayRun,
  type Payg,
  type Settings,
} from "@server/payroll";
import { FormulaBox } from "@/components/tax/TaxParts";
import { ChevronDownIcon } from "@/components/ui/icons";

interface Props {
  e: Employee;
  c: Computation;
  /** Step 8 for this employee: PAYG tax, super and net pay. */
  p: Payg;
  settings: Settings;
  run: PayRun | null;
  /** Current wizard step, or 0 when the panel is open on the pay run overview. */
  current: number;
  /** Which steps are open (see `onlyOpen`). Steps not in here are open only when they are the current step. */
  opened: Record<string, boolean> | undefined;
  onToggle: (step: number, open: boolean) => void;
  onGoto: (step: number) => void;
}

/**
 * Accordion state for the flow steps: only step `n` open (or none when `n` is 0).
 * Every step gets an entry, so no step falls back to "open when current".
 */
export function onlyOpen(n: number): Record<string, boolean> {
  return Object.fromEntries(WIZARD_STEPS.map((_, i) => [String(i + 1), i + 1 === n]));
}

/** Flow view: the eight steps for one employee. One step opens at a time to show its details. */
export function FlowView({ e, c, p, settings, run, current, opened, onToggle, onGoto }: Props) {
  const s = stepStates(e, c, run);
  const t = tfnCheck(e.tfn);
  const isOpen = (n: number) => (opened && Object.prototype.hasOwnProperty.call(opened, n) ? opened[n] : n === current);
  const work = c.lines.filter((L) => (L.kind === "work" || L.kind === "ot") && L.h > 0);
  const lv = c.lines.filter((L) => (L.kind === "leave" || L.kind === "unpaid") && L.h > 0);
  const used = c.lines.filter((L) => L.h > 0 && L.pct > 0);
  const workTotal = r2(sumAmounts(work) + sumAmounts(c.extras) + sumAmounts(c.items));
  const leaveTotal = r2(sumAmounts(lv) + (c.loading ? c.loading.amt : 0));
  const first = c.checks[0];

  const nodes: Array<{ v: string; d: string; b: ReactNode; x?: ReactNode }> = [
    {
      v: EMPLOYMENT_TYPE_NAME[e.type],
      d: `${EMPLOYMENT_TYPE_NAME[e.type]} · ${e.cls}`,
      b: (
        <>
          <R k="Name" v={e.name} />
          <R k="Employee ID" v={e.id} />
          <R k="Employment type" v={EMPLOYMENT_TYPE_NAME[e.type]} />
          <R k="Classification" v={e.cls} />
          <R k="Award" v="General Retail Industry Award 2020" />
          {e.title ? <R k="Job title" v={e.title} /> : null}
        </>
      ),
    },
    {
      v: maskTfn(e.tfn),
      d: t.l,
      b: (
        <>
          <R k="TFN" v={maskTfn(e.tfn)} />
          <R k="Check-digit test" v={t.l} cls={t.s === "ok" ? "" : "no"} />
          <R k="Resident for tax" v={e.resident ? "Yes" : "No"} />
          <R k="Tax-free threshold" v={e.tft ? "Claimed" : "Not claimed"} />
          <R k="HELP / study loan" v={e.help ? "Yes" : "No"} />
          <div className="fd-note">{t.n} Used in the tax step, not gross pay.</div>
        </>
      ),
    },
    {
      v: "",
      d: `Super applies on ${money(c.ote)} · no super ${money(c.nonOte)}`,
      b: (
        <>
          <R k="Super applies on (OTE)" v={money(c.ote)} cls="yes" f="ordinary hours, penalties, paid leave, loading, normal bonus" />
          <R k="No super" v={money(c.nonOte)} cls="no" f="overtime and unpaid leave" />
          <div className="fd-note">
            Super = {p.superPct}% × {money(p.superBase)} = <b>{money(p.sup)}</b>, paid on top of the pay (step 8).
          </div>
        </>
      ),
    },
    {
      v: money(c.base),
      d: c.salaried ? `${money(+e.salary)} ÷ 52 ÷ ${hours(c.hpw)}` : c.cas ? "Casual: base + 25% loading" : "Hourly rate",
      b: (
        <>
          {c.baseRows.map((row) => (
            <R key={row.label} k={row.label} v={row.value} cls={row.label === "Base hourly rate" ? "tot" : ""} f={row.formula} />
          ))}
          {used.length ? (
            <>
              <div className="fd-sub">Rates used this period</div>
              {used.map((L) => (
                <R key={L.k} k={L.l} v={money(L.rate)} f={`${money(c.base)} × ${L.pct}%`} />
              ))}
            </>
          ) : null}
        </>
      ),
      x: (
        <span className="branch">
          <em className={!c.cas ? "on" : ""}>Permanent rates</em>
          <em className={c.cas ? "on" : ""}>Casual + 25%</em>
        </span>
      ),
    },
    {
      v: money(workTotal),
      d: "Ordinary, penalties, overtime, bonus, allowances",
      b: (
        <>
          {work.length ? work.map((L) => <LineR key={L.k} L={L} />) : <None text="No hours entered yet." />}
          {[...c.extras, ...c.items].map((L) => (
            <LineR key={L.k} L={L} />
          ))}
          <R k="Subtotal" v={money(workTotal)} cls="tot" />
        </>
      ),
    },
    {
      v: money(leaveTotal),
      d: "Paid, unpaid, loading, hours check",
      b: (
        <>
          {lv.length ? lv.map((L) => <LineR key={L.k} L={L} />) : <None text="No leave this period." />}
          {c.loading ? <LineR L={c.loading} /> : null}
          <div className="fd-sub">Ordinary hours check</div>
          {c.cas ? (
            <R k="Hours worked" v={hours(c.ordW) + " hrs"} f="casuals have no fixed hours" />
          ) : (
            <R
              k="Worked + paid leave + unpaid"
              v={`${hours(c.counted)} / ${hours(c.expected ?? 0)} hrs`}
              f={`${hours(c.ordW)} + ${hours(c.paidL)} + ${hours(c.unpaidH)}`}
            />
          )}
          {first ? <div className={`fd-note ${first.t}`}>{first.m}</div> : null}
        </>
      ),
    },
    {
      v: money(c.gross),
      d: `Super applies on ${money(c.ote)} · no super ${money(c.nonOte)}`,
      b: (
        <>
          {c.all.length ? c.all.map((L) => <R key={L.k} k={L.l} v={money(L.amt)} cls={L.ote ? "" : L.amt ? "no" : ""} />) : <None text="No lines yet." />}
          <R k="Gross pay" v={money(c.gross)} cls="tot" />
          <R k="Super applies on (OTE)" v={money(c.ote)} cls="yes" />
          <R k="No super" v={money(c.nonOte)} cls="no" />
        </>
      ),
    },
    {
      v: p.ok ? money(p.tax) : "–",
      d: p.ok ? `${p.how.short} · net pay ${money(p.net)}` : "No tax table for this pay date",
      b: p.ok ? (
        <>
          <R k="Tax scale" v={p.how.short} f={p.how.why} />
          <R k="Gross pay" v={money(c.gross)} />
          {p.noWhAmt ? <R k={p.final ? "Less: taxed on its own, or no tax withheld" : "Less: no tax withheld"} v={"− " + money(p.noWhAmt)} cls="no" f={p.noWh.map((L) => L.l).join(", ")} /> : null}
          {p.adds.filter((x) => x.kind === "pre").map((x, i) => (
            <R key={i} k={"Less: " + x.l} v={"− " + money(x.amt)} cls="no" f={x.expr} />
          ))}
          <R k="Taxable pay" v={money(p.taxable)} cls="tot" />
          <FormulaBox e={e} c={c} p={p} settings={settings} />
          <R k={`Super ${p.superPct}% of OTE (on top)`} v={money(p.sup)} cls="yes" f={`${money(p.superBase)} × ${p.superPct}%`} />
          {p.adds.filter((x) => x.kind === "super").map((x, i) => (
            <R key={i} k={x.l} v={money(x.amt)} cls="yes" f={x.expr} />
          ))}
          {p.adds.filter((x) => x.kind === "post" || x.kind === "reimb").map((x, i) => (
            <R key={i} k={x.l} v={`${x.kind === "post" ? "−" : "+"} ${money(x.amt)}`} cls={x.kind === "post" ? "no" : ""} f={x.expr} />
          ))}
          <R k="Net pay" v={money(p.net)} cls="tot" f={p.pre || p.post || p.reimb ? undefined : `${money(c.gross)} − ${money(p.tax)}`} />
          <R k="Confirmed" v={run && run.confirmed[e.id] ? "Yes" : "Not yet"} />
        </>
      ) : (
        <None text="Choose a pay date on or after 1 July 2024." />
      ),
    },
  ];

  const dn = doneCount(s);
  return (
    <div className="flowwrap">
      <div className="prog">
        <div className="prog-top">
          <b>
            {dn} of {STEP_COUNT} steps complete
          </b>
          <span className="prog-pct num">{Math.round((dn / STEP_COUNT) * 100)}%</span>
        </div>
        <div className="bar">
          <i style={{ width: `${Math.round((dn / STEP_COUNT) * 100)}%` }} />
        </div>
        <small>
          {e.name} · {current ? `you're on step ${current}` : "pay run overview"} · click a step for details
        </small>
      </div>
      <div className="fl-list">
        {WIZARD_STEPS.map((w, i) => {
          const n = i + 1;
          const st = s[i];
          const nd = nodes[i];
          return (
            <details
              key={n}
              className={`fl ${st} ${n === current ? "cur" : ""}`}
              data-n={n}
              open={isOpen(n)}
              onToggle={(ev) => {
                const open = (ev.currentTarget as HTMLDetailsElement).open;
                if (open !== isOpen(n)) onToggle(n, open);
              }}
            >
              <summary
                onClick={(ev) => {
                  ev.preventDefault();
                  onToggle(n, !isOpen(n));
                }}
              >
                <span className="fn">{st === "done" ? "✓" : st === "warn" ? "!" : n}</span>
                <span className="fl-t">
                  <b>
                    {n}. {w.t}
                  </b>
                  <small>{nd.d}</small>
                  {nd.x}
                </span>
                <span className="fl-v num">{nd.v}</span>
                <span className="fl-c" aria-hidden="true">
                  <ChevronDownIcon />
                </span>
              </summary>
              <div className="fl-body">
                {nd.b}
                <a
                  href="#"
                  className="fl-go"
                  onClick={(ev) => {
                    ev.preventDefault();
                    onGoto(n);
                  }}
                >
                  Open step {n} →
                </a>
              </div>
            </details>
          );
        })}
      </div>
    </div>
  );
}

function R({ k, v, cls = "", f }: { k: ReactNode; v: string; cls?: string; f?: string }) {
  return (
    <div className={`fd-r ${cls}`}>
      <span>
        {k}
        {f ? <small>{f}</small> : null}
      </span>
      <span>{v}</span>
    </div>
  );
}

const None = ({ text }: { text: string }) => (
  <div className="fd-r">
    <span className="muted">{text}</span>
    <span></span>
  </div>
);

function LineR({ L }: { L: PayLine }) {
  const tag =
    L.amt === 0 ? <span className="cx-tag z">$0</span> : L.ote ? <span className="cx-tag y">super</span> : <span className="cx-tag n">no super</span>;
  return (
    <R
      k={
        <>
          {L.l} {tag}
        </>
      }
      v={money(L.amt)}
      cls={L.ote ? "" : L.amt ? "no" : ""}
      f={L.expr}
    />
  );
}
