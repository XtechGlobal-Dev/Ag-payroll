"use client";

import { useState } from "react";
import { ACTOR_CONDITIONS, MARITAL, STUDY_LOANS, TAX_SCALES, TFN_EXEMPTIONS } from "@server/payroll";
import { Cards, Check, Dialog, Note, Out, Pick, Problem, SaveBar, Section, Text, useForm, useOp, type TabProps } from "./kit";

const ATO_RESIDENCY = "https://www.ato.gov.au/calculators-and-tools/work-out-your-tax-residency";
const ATO_SCALES = "https://www.ato.gov.au/tax-rates-and-codes/payg-withholding-schedule-1-statement-of-formulas-for-calculating-amounts-to-be-withheld";

const figure = (n: number): string => (n ? String(n) : "");

/**
 * Taxes (as Xero's): the TFN or why there isn't one, residency, a withholding variation, the tax scale, the
 * offsets and loans, and leave loading. What a choice rules out is greyed out, as the server's check puts it
 * back to "no". Some answers aren't in the pay run's tax yet; the amber note says which.
 */
export function TaxesTab({ file, run, canEdit, say, onDirty }: TabProps) {
  const t = file.tabs.tax;
  const form = useForm(
    {
      tfn: "",
      exemption: t.exemption,
      resident: t.resident,
      variation: t.variation,
      variationPct: figure(t.variationPct),
      // someone taxed before this tab existed is on the ordinary scale
      scale: t.scale || (t.hasTfn && !t.variation ? (t.resident ? "regular" : "foreign") : ""),
      scaleDetail: t.scaleDetail,
      help: t.help,
      tft: t.tft,
      medicare: t.medicare as string,
      offsetOn: t.offset > 0,
      offset: figure(t.offset),
      extraOn: t.extra > 0,
      extra: figure(t.extra),
      loadOn: t.loadOn,
      loadingSuper: t.loadingSuper,
    },
    onDirty,
  );
  const v = form.value;
  const op = useOp(run, say);
  const [loans, setLoans] = useState(false);
  const notQuoted = v.exemption === "notquoted";
  const casual = file.tabs.employment.basis === "cas";
  /** Nothing below the scale applies. */
  const off = v.variation || notQuoted;
  const noTft = off || !v.resident || v.scale === "horticulture";
  const noOffset = noTft || !v.tft;

  return (
    <div className="edt-card" ref={op.root} aria-busy={op.busy}>
      <h3 className="edt-card-h">Tax details</h3>
      <Problem error={op.error} />
      {file.tabs.taxNotUsed.length > 0 && (
        <div className="et-banner">
          <Note tone="warn">
            <b>Saved, but not in the pay run&apos;s tax yet:</b> {file.tabs.taxNotUsed.join(", ")}. Check their tax before you pay them.
          </Note>
        </div>
      )}

      <Section title="Tax file number" disabled={!canEdit}>
        <Text
          label="Tax file number (TFN)"
          value={v.tfn}
          onChange={(tfn) => form.set({ tfn, exemption: "" })}
          inputMode="numeric"
          maxLength={11}
          placeholder={t.tfnMask === "Not provided" ? "" : t.tfnMask}
          error={op.errors.tfn}
          hint={v.exemption && t.hasTfn ? "Saving takes the TFN on file off" : t.hasTfn && !v.tfn ? "Leave it empty to keep the TFN on file" : "9 digits"}
        />
        <Pick label="Or a TFN exemption" none="Select type" options={TFN_EXEMPTIONS} value={v.exemption} onChange={(exemption) => form.set({ exemption, tfn: "" })} error={op.errors.exemption} hint={TFN_EXEMPTIONS.find(([k]) => k === v.exemption)?.[2]} />
      </Section>

      <Section
        title="Residency status for tax purposes"
        lead={
          <>
            Their residency status affects how they&apos;ll be taxed. <Out href={ATO_RESIDENCY}>Work out their residency status</Out>
          </>
        }
        disabled={!canEdit}
      >
        <Cards
          name="Residency status"
          value={v.resident ? "r" : "f"}
          onChange={(x) => form.set(x === "f" ? { resident: false, tft: false, offsetOn: false, medicare: "none", scale: "", scaleDetail: "" } : { resident: true, scale: "", scaleDetail: "" })}
          options={[
            ["r", "Australian resident", ""],
            ["f", "Foreign resident", ""],
          ]}
        />
      </Section>

      <Section title="Withholding variation" disabled={!canEdit} plain>
        <Check label="Has approved withholding variation" checked={v.variation} disabled={notQuoted} onChange={(variation) => form.set({ variation })}>
          <Text label="Withholding variation percentage" unit="%" inputMode="decimal" value={v.variationPct} onChange={(variationPct) => form.set({ variationPct })} error={op.errors.variationPct} hint="It takes the place of the tax scale: PAYG is this percentage of taxable pay" />
        </Check>
      </Section>

      <Section
        title="Tax scale"
        lead={
          <>
            The tax scale determines the PAYG withheld each pay. <Out href={ATO_SCALES}>Learn more about tax scales</Out>
          </>
        }
        disabled={!canEdit}
      >
        <Pick
          label="Tax scale type"
          none={v.variation ? "Not applicable with a withholding variation" : notQuoted ? "Not applicable for this TFN exemption" : "Please select"}
          options={off ? [] : TAX_SCALES[v.resident ? "resident" : "foreign"]}
          value={off ? "" : v.scale}
          onChange={(scale) => form.set({ scale, scaleDetail: "", ...(scale === "horticulture" ? { tft: false, offsetOn: false } : {}) })}
          disabled={off}
          error={op.errors.scale}
        />
        {!off && v.scale === "actors" && <Pick label="Working conditions" none="Please select" options={ACTOR_CONDITIONS} value={v.scaleDetail} onChange={(scaleDetail) => form.set({ scaleDetail })} error={op.errors.scaleDetail} />}
        {!off && v.scale === "seniors" && <Pick label="Marital status" none="Please select" options={MARITAL} value={v.scaleDetail} onChange={(scaleDetail) => form.set({ scaleDetail })} error={op.errors.scaleDetail} />}
        {/* what is saved decides it, so it says nothing while something else is chosen */}
        {!form.dirty && (
          <Note>
            <b>Pay runs use {file.tax.scale}.</b> {file.tax.why}
          </Note>
        )}
      </Section>

      <Section title="Tax offset and variations" disabled={!canEdit} plain>
        <div className="et-stack">
          <div className="et-sub">
            Study, training and support loans
            <button type="button" className="inv-link" onClick={() => setLoans(true)}>
              View list
            </button>
          </div>
          <Check label="Has study or training loans" checked={v.help && !off} disabled={off} onChange={(help) => form.set({ help })} />
          <hr />
          <div className="et-sub">Tax-free threshold</div>
          <Check label="Claim the tax-free threshold" checked={v.tft && !noTft} disabled={noTft} onChange={(tft) => form.set({ tft, ...(tft ? {} : { offsetOn: false }) })} />
          <hr />
          <div className="et-narrow">
            <Pick
              label="Medicare levy exemption"
              options={[["none", "None"], ["half", "Half"], ["full", "Full"]]}
              value={noTft ? "none" : v.medicare}
              disabled={noTft}
              onChange={(medicare) => form.set({ medicare })}
              hint="From their Medicare levy variation declaration. It needs the tax-free threshold."
            />
          </div>
          <hr />
          <Check label="Other tax offset claimed" tip="The offset for the whole financial year, shared over its pay periods" checked={v.offsetOn && !noOffset} disabled={noOffset} onChange={(offsetOn) => form.set({ offsetOn })}>
            <Text label="Offset for the year" unit="$" inputMode="decimal" value={v.offset} onChange={(offset) => form.set({ offset })} error={op.errors.offset} />
          </Check>
          <Check label="Increase amount of tax withheld each pay period" tip="They have asked for more tax to be withheld each pay run" checked={v.extraOn && !off} disabled={off} onChange={(extraOn) => form.set({ extraOn })}>
            <Text label="Extra tax each pay" unit="$" inputMode="decimal" value={v.extra} onChange={(extra) => form.set({ extra })} error={op.errors.extra} />
          </Check>
          {off && <p className="inv-hint">Tax offsets and variations are not available {v.variation ? "with an approved withholding variation" : "without a TFN"}.</p>}
        </div>
      </Section>

      <Section title="Leave loading" disabled={!canEdit} plain>
        <Check label="Eligible for leave loading" tip={casual ? "Casuals don't get leave loading" : "A percentage on top of ordinary earnings when they take annual leave (17.5%)"} checked={v.loadOn && !casual} disabled={casual} onChange={(loadOn) => form.set({ loadOn })}>
          <Check label="Calculate superannuation on leave loading" tip="Kept on file. Pay runs follow the award's rule." checked={v.loadingSuper} onChange={(loadingSuper) => form.set({ loadingSuper })} />
        </Check>
      </Section>

      {file.onboarded.length > 0 && (
        <Section title="From their self-onboarding" lead="What they answered that isn't on this form." plain>
          <div className="edt-sent">
            <dl>
              {file.onboarded.map(([label, value]) => (
                <div className="edt-row" key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </Section>
      )}

      {canEdit && <SaveBar busy={op.busy} dirty={form.dirty} onCancel={() => (form.reset(), op.clear())} onSave={() => op.send("tax", v, () => form.saved({ tfn: "" }))} />}

      {loans && (
        <Dialog
          title="Study, training and support loans"
          onClose={() => setLoans(false)}
          foot={
            <button type="button" className="bbtn primary" onClick={() => setLoans(false)}>
              Close
            </button>
          }
        >
          <ul className="et-bullets">
            {STUDY_LOANS.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </Dialog>
      )}
    </div>
  );
}
