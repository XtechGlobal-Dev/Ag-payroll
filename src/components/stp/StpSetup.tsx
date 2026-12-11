"use client";

import { useState } from "react";
import { formatAbn, type StpPayer } from "@server/payroll";
import { Locked, Pick, Problem, Text, useOp, type RunOp } from "@/components/employees/tabs/kit";

/** Who the ATO hears from: it goes on every pay run's report. */
export function StpSetup({ payer, abn, canEdit, run, say }: { payer: StpPayer; abn: string | null; canEdit: boolean; run: RunOp; say: (msg: string) => void }) {
  const op = useOp(run, say);
  const [v, set] = useState(payer);
  const put = (part: Partial<StpPayer>) => set({ ...v, ...part });
  return (
    <div className="stp-setup">
      <h3>Details for the ATO</h3>
      <p>They go on every pay run&apos;s report.</p>
      <fieldset disabled={!canEdit || op.busy}>
        <div className="et-form" ref={op.root}>
          <Problem error={op.error} />
          <div className="et-two">
            <Locked label="ABN" value={abn ? formatAbn(abn) : "Not set"} hint="From Accountant Genie" />
            <Text label="Branch number" inputMode="numeric" value={v.branch} onChange={(branch) => put({ branch })} maxLength={3} error={op.errors.branch} hint="001, unless the ATO gave you another" />
          </div>
          <div className="et-two">
            <Text label="Contact name" value={v.contact} onChange={(contact) => put({ contact })} maxLength={60} error={op.errors.contact} />
            <Text label="Contact phone" inputMode="tel" value={v.phone} onChange={(phone) => put({ phone })} maxLength={20} error={op.errors.phone} />
          </div>
          <Text label="Contact email" inputMode="email" value={v.email} onChange={(email) => put({ email })} maxLength={100} error={op.errors.email} />
          <div className="et-two">
            <Pick label="Who lodges it" options={[["employer", "The business"], ["agent", "A registered tax or BAS agent"]] as const} value={v.by} onChange={(by) => put({ by: by === "agent" ? "agent" : "employer" })} />
            {v.by === "agent" && <Text label="Registered agent number" inputMode="numeric" value={v.agent} onChange={(agent) => put({ agent })} maxLength={10} error={op.errors.agent} />}
          </div>
        </div>
      </fieldset>
      {canEdit && (
        <button type="button" className="bbtn primary" disabled={op.busy} onClick={() => op.send("payer", v)}>
          {op.busy ? "Saving…" : "Save"}
        </button>
      )}
    </div>
  );
}
