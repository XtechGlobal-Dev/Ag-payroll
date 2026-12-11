"use client";

import { useRef, useState } from "react";
import { LOGO_MAX_CHARS, ORG_ACCOUNTS, type OrgSettings, type PayFromRow } from "@server/payroll";
import { Check, Note, Problem, SaveBar, Section, Text, useForm, useOp } from "@/components/employees/tabs/kit";
import { AccountField } from "@/components/ui/AccountField";
import { Duo } from "@/components/ui/duo-icons";
import type { SettingOp } from "./SettingsPage";

/** The size Xero asks for, which fits a payslip's head. */
const [LOGO_W, LOGO_H] = [529, 139];
const MAX_MB = 1;

/** A chosen picture as a PNG (or, when that is too big, a JPEG) data URL no bigger than the payslip needs. */
async function logoOf(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    if (!img.naturalWidth) throw new Error("empty");
    const scale = Math.min(1, LOGO_W / img.naturalWidth, LOGO_H / img.naturalHeight);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("no canvas");
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const png = canvas.toDataURL("image/png");
    if (png.length <= LOGO_MAX_CHARS) return png;
    // a JPEG has no see-through parts: they come out white, as the payslip is
    ctx.globalCompositeOperation = "destination-over";
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const jpg = canvas.toDataURL("image/jpeg", 0.85);
    if (jpg.length <= LOGO_MAX_CHARS) return jpg;
    throw new Error("too big");
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Payroll settings' Organisation tab (as Xero's): the payroll accounts, what payslips show, and the logo on them. */
export function OrgTab({ companyId, org, payFrom, run, say, canEdit, onDirty }: { companyId: string; org: OrgSettings; payFrom: PayFromRow; run: SettingOp; say: (msg: string) => void; canEdit: boolean; onDirty: (dirty: boolean) => void }) {
  const form = useForm({ ...org, payFrom }, onDirty);
  const v = form.value;
  const pf = v.payFrom;
  const put = (part: Partial<PayFromRow>) => form.set({ payFrom: { ...pf, ...part } });
  const op = useOp(run, say);
  const picker = useRef<HTMLInputElement>(null);
  const [bad, setBad] = useState("");
  const choose = async (file: File | undefined) => {
    if (picker.current) picker.current.value = "";
    if (!file) return;
    if (!/^image\/(png|jpeg)$/.test(file.type)) return setBad("Choose a JPG or PNG picture.");
    if (file.size > MAX_MB * 1024 * 1024) return setBad(`That file is bigger than ${MAX_MB} MB. Choose a smaller one.`);
    try {
      form.set({ logo: await logoOf(file) });
      setBad("");
    } catch {
      setBad("That file isn't a picture Payroll can read. Choose another JPG or PNG.");
    }
  };
  const wrong = bad || op.errors.logo?.[0];
  return (
    <>
      <div className="ps-org" ref={op.root} aria-busy={op.busy}>
        <Problem error={op.error} />
        <Section icon="note" tone="blue" title="Payroll accounts" lead="The accounts in Accountant Genie a pay run's figures belong to." disabled={!canEdit}>
          {ORG_ACCOUNTS.map(([k, label]) => (
            <AccountField key={k} companyId={companyId} label={label} value={v.accounts[k] ?? ""} onChange={(code) => form.set({ accounts: { ...v.accounts, [k]: code } })} />
          ))}
          <Note>Each pay run&apos;s ledger journal uses these accounts. Payroll can&apos;t post it to Accountant Genie yet: download it from the pay run and enter it there.</Note>
        </Section>
        <Section icon="bank" tone="green" title="Paying wages" lead="The account wages are paid from. Each pay run's bank file (ABA) needs it." disabled={!canEdit}>
          <Text label="Account name" value={pf.name} error={op.errors.pname} onChange={(name) => put({ name })} maxLength={26} hint="As your bank writes it" />
          <Text label="BSB" value={pf.bsb} error={op.errors.pbsb} onChange={(bsb) => put({ bsb })} inputMode="numeric" maxLength={7} placeholder="062-000" />
          <Text label="Account number" value={pf.account} error={op.errors.pacc} onChange={(account) => put({ account })} inputMode="numeric" maxLength={12} lock={!!pf.kept && !pf.account} placeholder={pf.kept} hint={pf.kept ? "Leave it blank to keep the one on file" : undefined} />
          <Text label="Bank" value={pf.bank} error={op.errors.pbank} onChange={(bank) => put({ bank: bank.toUpperCase() })} maxLength={3} placeholder="CBA" tip="Your bank's three letters: CBA, NAB, WBC, ANZ, STG, BQL and so on." />
          <Text label="Direct entry user ID" optional value={pf.userId} error={op.errors.puser} onChange={(userId) => put({ userId })} inputMode="numeric" maxLength={6} hint="Only if your bank gave you one" />
          <Text label="Statement text" optional value={pf.text} onChange={(words) => put({ text: words })} maxLength={18} hint="What staff see on their bank statement" />
          <Check box label="Add a balancing line" line="Only if your bank asks for a balanced file" checked={pf.balance} onChange={(balance) => put({ balance })} />
        </Section>
        <Section icon="receipt" tone="amber" title="Payslip options" lead="What every payslip shows, besides the pay." disabled={!canEdit}>
          <Check box label="Show annual salary" line="For employees on a salary" checked={v.salary} onChange={(salary) => form.set({ salary })} />
          <Check box label="Show employment basis" line="Full-time, part-time or casual" checked={v.basis} onChange={(basis) => form.set({ basis })} />
        </Section>
        <Section icon="shop" tone="violet" title="Payslip logo" lead={`A JPG or PNG up to ${MAX_MB} MB. ${LOGO_W} by ${LOGO_H} pixels fits best.`} disabled={!canEdit} plain>
          <div className="ps-logo">
            <div className={`ps-logo-box${v.logo ? "" : " none"}`}>
              {v.logo ? (
                // eslint-disable-next-line @next/next/no-img-element -- a small data URL
                <img src={v.logo} alt="The logo on payslips" />
              ) : (
                <span>No logo yet</span>
              )}
            </div>
            {canEdit && (
              <div className="ps-logo-do">
                <input ref={picker} type="file" accept="image/jpeg,image/png" className="sr" tabIndex={-1} aria-hidden="true" onChange={(ev) => void choose(ev.target.files?.[0])} />
                <button type="button" className="bbtn" onClick={() => picker.current?.click()}>
                  <Duo name="upload" size={16} line />
                  {v.logo ? "Change logo" : "Upload logo"}
                </button>
                {v.logo && (
                  <button type="button" className="bbtn danger" onClick={() => (form.set({ logo: "" }), setBad(""))}>
                    Remove
                  </button>
                )}
              </div>
            )}
            {wrong && (
              <p className="inv-err" role="alert">
                {wrong}
              </p>
            )}
          </div>
        </Section>
      </div>
      {canEdit && <SaveBar busy={op.busy} dirty={form.dirty} onCancel={() => (form.reset(), op.clear(), setBad(""))} onSave={() => op.send("org", v, form.saved)} />}
    </>
  );
}
