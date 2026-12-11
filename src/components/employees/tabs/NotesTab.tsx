"use client";

import { useState } from "react";
import { NOTE_MAX } from "@server/payroll";
import { Tile } from "@/components/employees/PersonalFields";
import { Duo } from "@/components/ui/duo-icons";
import { Dialog, Empty, Problem, useOp, type TabProps } from "./kit";

/** One time zone for everyone, so the server and the browser draw the same words. */
const when = (at: string): string => new Date(at).toLocaleString("en-AU", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Australia/Sydney" });

/** Notes (as Xero's): what the firm wants to remember about an employee, newest first, with a search. */
export function NotesTab({ file, run, canEdit, say }: TabProps) {
  const { notes } = file.tabs;
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<{ by: "at" | "by"; up: boolean }>({ by: "at", up: false });
  const [adding, setAdding] = useState(false);
  const needle = q.trim().toLowerCase();
  const rows = notes
    .filter((n) => !needle || `${n.text} ${n.by}`.toLowerCase().includes(needle))
    .sort((a, b) => (sort.up ? 1 : -1) * a[sort.by].localeCompare(b[sort.by]));
  const head = (by: "at" | "by", label: string) => (
    <th scope="col" aria-sort={sort.by === by ? (sort.up ? "ascending" : "descending") : undefined}>
      <button type="button" onClick={() => setSort({ by, up: sort.by === by ? !sort.up : by === "by" })}>
        {label} <span aria-hidden="true">{sort.by === by ? (sort.up ? "↑" : "↓") : ""}</span>
      </button>
    </th>
  );
  const button = (
    <button type="button" className="bbtn primary" onClick={() => setAdding(true)}>
      <Duo name="plus" size={16} stroke={2.2} />
      Add new note
    </button>
  );
  return (
    <div className="edt-card">
      <div className="edt-card-h edt-head">
        <h3 className="edt-h4">
          <Tile icon="pencil" tone="sky" />
          Notes
        </h3>
        <div className="et-head-tools">
          {notes.length > 0 && (
            <div className="dir-search">
              <Duo name="search" size={17} line />
              <input type="search" aria-label="Search notes" placeholder="Search notes" value={q} onChange={(ev) => setQ(ev.target.value)} />
            </div>
          )}
          {canEdit && notes.length > 0 && button}
        </div>
      </div>
      {!notes.length ? (
        <Empty icon={<Duo name="pencil" size={26} line />} title="No notes added" text={canEdit ? "Keep anything worth remembering about them here." : "Nothing has been written yet."}>
          {canEdit && button}
        </Empty>
      ) : !rows.length ? (
        <Empty title="No notes match" text="Try another search." />
      ) : (
        <div className="et-scroll">
          <table className="et-table">
            <thead>
              <tr>
                {head("at", "Date / time")}
                {head("by", "User")}
                <th scope="col">Note</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((n) => (
                <tr key={n.id}>
                  <td className="num et-nowrap">{when(n.at)}</td>
                  <td>{n.by}</td>
                  <td className="et-note-text">{n.text}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="et-foot">
        Showing {rows.length} {rows.length === 1 ? "note" : "notes"}
      </p>
      {adding && <NoteDialog run={run} say={say} onClose={() => setAdding(false)} />}
    </div>
  );
}

function NoteDialog({ run, say, onClose }: Pick<TabProps, "run" | "say"> & { onClose: () => void }) {
  const op = useOp(run, say);
  const [text, setText] = useState("");
  return (
    <Dialog
      title="Add new note"
      onClose={onClose}
      busy={op.busy}
      foot={
        <>
          <button type="button" className="bbtn" disabled={op.busy} onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="bbtn primary" disabled={op.busy || !text.trim()} onClick={() => op.send("note", { text }, onClose)}>
            {op.busy ? "Saving…" : "Save"}
          </button>
        </>
      }
    >
      <div className="et-form" ref={op.root}>
        <Problem error={op.error ?? op.errors.text?.[0]} />
        <textarea className="inv-input et-area" aria-label="Note" rows={6} maxLength={NOTE_MAX} value={text} onChange={(ev) => setText(ev.target.value)} />
        <span className="et-count num">{NOTE_MAX - text.length}</span>
      </div>
    </Dialog>
  );
}
