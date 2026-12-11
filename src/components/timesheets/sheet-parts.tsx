import { initials, sheetStageLabel, type SheetStage } from "@server/payroll";

/** The parts the list of timesheets and one timesheet share (the user's design images, 2026-12-11). */

const STAGE: Record<SheetStage, string> = { pending: "wait", draft: "draft", approved: "ok", declined: "bad", processed: "paid" };

/** Where a timesheet is: a pill with a dot. "missing" is one nobody has made. */
export function Stage({ stage }: { stage: SheetStage | "missing" }) {
  return <span className={`ts-stage ${stage === "missing" ? "wait" : STAGE[stage]}`}>{stage === "missing" ? "Missing" : sheetStageLabel(stage)}</span>;
}

/** Someone's photo, or their initials on a colour that stays theirs (by their employee number). */
export function SheetFace({ id, name, photo }: { id: string; name: string; photo: string }) {
  if (photo)
    // eslint-disable-next-line @next/next/no-img-element -- a small data URL
    return <img className="emp-av" src={photo} alt="" width={40} height={40} />;
  return (
    <span className={`emp-av ts-av t${(Number(/\d+/.exec(id)?.[0]) || 0) % 8}`} aria-hidden="true">
      {initials(name)}
    </span>
  );
}

const line = { fill: "none", stroke: "currentColor", strokeWidth: 2.2, strokeLinecap: "round", strokeLinejoin: "round" } as const;
export const Tick = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" {...line} aria-hidden="true">
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
);
export const Arrow = ({ back }: { back?: boolean }) => (
  <svg width="15" height="15" viewBox="0 0 24 24" {...line} aria-hidden="true">
    <path d={back ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"} />
  </svg>
);
