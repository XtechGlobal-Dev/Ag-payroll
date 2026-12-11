"use client";

import { useState } from "react";
import { ACTOR_CONDITIONS, MARITAL, STUDY_LOANS, TAX_SCALES, TFN_EXEMPTIONS } from "@server/payroll";
import { CardHead, Cards, Check, Dialog, Named, Note, Out, Pick, Problem, SaveBar, Section, Text, useForm, useOp, type TabProps } from "./kit";

const ATO_RESIDENCY = "https://www.ato.gov.au/calculators-and-tools/work-out-your-tax-residency";
const ATO_SCALES = "https://www.ato.gov.au/tax-rates-and-codes/payg-withholding-schedule-1-statement-of-formulas-for-calculating-amounts-to-be-withheld";

const figure = (n: number): string => (n ? String(n) : "");

/**
 * Taxes (as Xero's; its look is the user's design image of 2026-12-11): the TFN or why there isn't one, residency, a withholding variation, the tax scale, the
 * offsets and loans, and leave loading. What a choice rules out is greyed out, as the server's check puts it
 * back to "no". Some answers aren't in the pay run's tax yet; the amber note says which.
 */
export function TaxesTab({ file, run, canEdit, say, onDirty, history }: TabProps) {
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
  const onFile = t.hasTfn && !v.tfn;
  /** "Scale 2: tax-free threshold claimed", and the 2. What is saved decides it, not what is chosen now. */
  const scale = file.tax.scale.replace(" · ", ": ");
  const scaleNo = /^Scale (\d)/.exec(scale)?.[1] ?? "";
  const wrong = Object.keys(op.errors).length;

  return (
    <>
      <div className="edt-card et-tax" ref={op.root} aria-busy={op.busy}>
        <CardHead title="Tax details" dirty={canEdit ? form.dirty : undefined} />
        <Problem error={op.error} />
        {file.tabs.taxNotUsed.length > 0 && (
          <div className="et-banner">
            <Note tone="warn">
              <b>Saved, but not in the pay run&apos;s tax yet:</b> {file.tabs.taxNotUsed.join(", ")}. Check their tax before you pay them.
            </Note>
          </div>
        )}

        <Section icon="card" tone="blue" title="Tax file number" disabled={!canEdit}>
          <div className="edt-full et-or">
            <Text
              label="Tax file number (TFN)"
              value={v.tfn}
              onChange={(tfn) => form.set({ tfn, exemption: "" })}
              inputMode="numeric"
              maxLength={11}
              lock={onFile}
              placeholder={t.tfnMask === "Not provided" ? "" : t.tfnMask}
              error={op.errors.tfn}
              hint={v.exemption && t.hasTfn ? "Saving takes the TFN on file off" : onFile ? "On file. Leave it empty to keep it, or type a new one" : "9 digits"}
            />
            <span className="et-or-word" aria-hidden="true">
              or
            </span>
            <Pick
              label="TFN exemption"
              none="No exemption"
              options={TFN_EXEMPTIONS}
              value={v.exemption}
              onChange={(exemption) => form.set({ exemption, tfn: "" })}
              error={op.errors.exemption}
              hint={TFN_EXEMPTIONS.find(([k]) => k === v.exemption)?.[2] ?? "Use one only if they have no TFN to give you"}
            />
          </div>
        </Section>

        <Section
          icon="globe"
          tone="violet"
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
              ["r", "Australian resident", "Lives in Australia for tax purposes", "pin"],
              ["f", "Foreign resident", "Can't claim the tax-free threshold", "globe"],
            ]}
          />
        </Section>

        <Section icon="percent" tone="amber" title="Withholding variation" lead="An ATO approval to withhold at a different rate." disabled={!canEdit}>
          <Named name="ATO approval">
            <Check box label="Has approved withholding variation" line="They gave you an approval letter from the ATO" checked={v.variation} disabled={notQuoted} onChange={(variation) => form.set({ variation })}>
              <Text label="Withholding variation percentage" unit="%" inputMode="decimal" value={v.variationPct} onChange={(variationPct) => form.set({ variationPct })} error={op.errors.variationPct} hint="It takes the place of the tax scale: PAYG is this percentage of taxable pay" />
            </Check>
          </Named>
        </Section>

        <Section
          icon="dollar"
          tone="green"
          title="Tax scale"
          lead={
            <>
              The tax scale sets the PAYG withheld each pay. <Out href={ATO_SCALES}>Learn more about tax scales</Out>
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
          <div className="edt-full et-scale">
            <span className="et-scale-no" aria-hidden="true">
              {scaleNo ? (
                <>
                  <small>Scale</small>
                  <b className="num">{scaleNo}</b>
                </>
              ) : (
                <b>%</b>
              )}
            </span>
            <span>
              <b>
                Pay runs use {scale}
                {form.dirty && ", until you save"}
              </b>
              <small>{form.dirty ? "Saving works the scale out again from what you choose here." : file.tax.why}</small>
            </span>
          </div>
        </Section>

        <Section icon="sliders" tone="sky" title="Tax offset and variations" disabled={!canEdit}>
          <Named
            name="Study and training support loans"
            end={
              <button type="button" className="inv-link" onClick={() => setLoans(true)}>
                Which loans count?
              </button>
            }
          >
            <Check box label="Has study or training loans" line="Extra tax is withheld to repay the loan" checked={v.help && !off} disabled={off} onChange={(help) => form.set({ help })} />
          </Named>
          <Named name="Tax-free threshold">
            <Check box label="Claim the tax-free threshold" line="Only from one employer at a time" checked={v.tft && !noTft} disabled={noTft} onChange={(tft) => form.set({ tft, ...(tft ? {} : { offsetOn: false }) })} />
          </Named>
          <Pick
            label="Medicare levy exemption"
            options={[["none", "None"], ["half", "Half"], ["full", "Full"]]}
            value={noTft ? "none" : v.medicare}
            disabled={noTft}
            onChange={(medicare) => form.set({ medicare })}
            hint="From their Medicare levy variation declaration. It needs the tax-free threshold"
          />
          <Named name="Other tax offsets">
            <Check box label="Other tax offset claimed" line="Zone, dependant or other offsets on their declaration" checked={v.offsetOn && !noOffset} disabled={noOffset} onChange={(offsetOn) => form.set({ offsetOn })}>
              <Text label="Offset for the year" unit="$" inputMode="decimal" value={v.offset} onChange={(offset) => form.set({ offset })} error={op.errors.offset} hint="For the whole financial year, shared over its pay periods" />
            </Check>
          </Named>
          <Named name="Extra tax withheld">
            <Check box label="Increase amount of tax withheld each pay period" line="They asked you to withhold extra tax" checked={v.extraOn && !off} disabled={off} onChange={(extraOn) => form.set({ extraOn })}>
              <Text label="Extra tax each pay" unit="$" inputMode="decimal" value={v.extra} onChange={(extra) => form.set({ extra })} error={op.errors.extra} />
            </Check>
          </Named>
          {off && <p className="edt-full inv-hint">Tax offsets and variations are not available {v.variation ? "with an approved withholding variation" : "without a TFN"}.</p>}
        </Section>

        <Section icon="sun" tone="pink" title="Leave loading" disabled={!canEdit}>
          <Named name="Eligibility">
            <Check box label="Eligible for leave loading" line={casual ? "Casuals don't get leave loading" : "Usually 17.5% on top of annual leave pay"} checked={v.loadOn && !casual} disabled={casual} onChange={(loadOn) => form.set({ loadOn })} />
          </Named>
          <Named name="Superannuation">
            <Check box label="Calculate superannuation on leave loading" line="Only if their award says super is payable on it" checked={v.loadingSuper && v.loadOn && !casual} disabled={casual || !v.loadOn} onChange={(loadingSuper) => form.set({ loadingSuper })} />
          </Named>
        </Section>

        {file.onboarded.length > 0 && (
          <Section icon="userin" tone="grey" title="From their self-onboarding" lead="What they answered that isn't on this form." plain>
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
      </div>

      {history}

      {canEdit && (
        <SaveBar
          busy={op.busy}
          dirty={form.dirty}
          onCancel={() => (form.reset(), op.clear())}
          onSave={() => op.send("tax", v, () => form.saved({ tfn: "" }))}
          left={
            <span className={`edt-note${wrong ? " imp-why" : ""}`}>
              {wrong ? `Fix the ${wrong === 1 ? "field" : `${wrong} fields`} marked in red` : form.dirty ? "Save to keep what you changed" : `Pay runs use ${scale}`}
            </span>
          }
        />
      )}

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
    </>
  );
}
