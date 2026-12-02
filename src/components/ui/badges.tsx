import { initials, tfnCheck, type EmployeeStatus, type PayLine } from "@server/payroll";

const AVATAR_COLOURS: ReadonlyArray<readonly [string, string]> = [
  ["#e8f0ff", "#1d4ed8"],
  ["#ddf6ef", "#05705a"],
  ["#fff0d2", "#8a5a00"],
  ["#fde7f0", "#a1356a"],
  ["#e6f0fd", "#1d5bb5"],
];

export function Avatar({ name, size = 30 }: { name: string; size?: number }) {
  const i = [...String(name)].reduce((a, c) => a + c.charCodeAt(0), 0) % AVATAR_COLOURS.length;
  const [bg, fg] = AVATAR_COLOURS[i];
  return (
    <span className="avatar" style={{ width: size, height: size, background: bg, color: fg }}>
      {initials(name)}
    </span>
  );
}

/** Ready / Review / Fix pill on the pay run table. */
export function StatusPill({ status }: { status: EmployeeStatus }) {
  if (status === "ok") return <span className="spill ok"><i>✓</i>Ready</span>;
  if (status === "warn") return <span className="spill warn"><i>!</i>Review</span>;
  return <span className="spill bad"><i>!</i>Fix</span>;
}

/** TFN status pill (Valid / Not provided / Check). */
export function TfnPill({ tfn }: { tfn: string }) {
  const t = tfnCheck(tfn);
  if (t.s === "ok") return <span className="spill ok"><i>✓</i>Valid</span>;
  if (t.s === "none") return <span className="spill warn"><i>!</i>Not provided</span>;
  return <span className="spill bad"><i>!</i>Check</span>;
}

/** Whether super applies to a pay line. */
export function SuperBadge({ line }: { line: PayLine }) {
  if (line.amt === 0) return <span className="badge badge-grey">$0 · no super</span>;
  return line.ote ? <span className="badge badge-green">Super applies</span> : <span className="badge badge-amber">No super</span>;
}

export const SuperYesNo = ({ ote }: { ote: boolean }) =>
  ote ? <span className="badge badge-green">Super applies</span> : <span className="badge badge-amber">No super</span>;

export const stripeClass = (x: PayLine): string => (x.amt === 0 ? "s-zero" : x.ote ? "s-ote" : "s-no");
