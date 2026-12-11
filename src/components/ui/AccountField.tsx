"use client";

import { useEffect, useId, useState } from "react";
import { accountsAction } from "@/app/employee-actions";

/** Each business's accounts, asked for once while the app is open. */
const asked = new Map<string, Promise<{ code: string; name: string }[]>>();
const accountsOf = (companyId: string) => {
  let list = asked.get(companyId);
  if (!list) {
    list = accountsAction(companyId).catch(() => []);
    asked.set(companyId, list);
    // nothing came back (Accountant Genie was away): ask again next time
    void list.then((all) => all.length || asked.delete(companyId));
  }
  return list;
};

/** An account code from Accountant Genie's chart (2026-12-11): type a code, or choose from the business's accounts. */
export function AccountField({ companyId, label, value, onChange }: { companyId: string; label: string; value: string; onChange: (v: string) => void }) {
  const id = useId();
  const [list, setList] = useState<readonly { code: string; name: string }[]>([]);
  useEffect(() => {
    let on = true;
    void accountsOf(companyId).then((all) => on && setList(all));
    return () => {
      on = false;
    };
  }, [companyId]);
  const name = list.find((a) => a.code === value.trim())?.name;
  return (
    <div className="inv-field">
      <div className="edt-lab">
        <label htmlFor={id}>
          {label}
          <span> (optional)</span>
        </label>
      </div>
      <input id={id} className="inv-input" list={`${id}-l`} value={value} maxLength={20} autoComplete="off" placeholder="Account code" aria-describedby={`${id}-h`} onChange={(e) => onChange(e.target.value)} />
      <datalist id={`${id}-l`}>
        {list.map((a) => (
          <option key={a.code} value={a.code}>
            {a.name}
          </option>
        ))}
      </datalist>
      <span className="inv-hint" id={`${id}-h`}>
        {name ?? "A code from their chart of accounts in Accountant Genie"}
      </span>
    </div>
  );
}
