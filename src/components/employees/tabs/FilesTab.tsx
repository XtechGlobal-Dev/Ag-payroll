"use client";

import { useRef, useState } from "react";
import { checkFile, FILE_ACCEPT, FILE_MAX_BYTES, fileSize, type EmployeeFileRow } from "@server/payroll";
import { Tile } from "@/components/employees/PersonalFields";
import { Duo } from "@/components/ui/duo-icons";
import { Ask, Dialog, Empty, Problem } from "./kit";

/** What the Files tab does with the server (a preview page passes its own). */
export interface FilesApi {
  add: (file: File) => Promise<void>;
  remove: (id: string) => Promise<void>;
  href: (id: string) => string;
  /** The list changed: read it again. */
  changed: () => void;
}

/** An answer that isn't a success, as the message to show. */
async function must(res: Response): Promise<void> {
  if (res.ok) return;
  const body = (await res.json().catch(() => null)) as { error?: string } | null;
  throw new Error(body?.error ?? (res.status === 413 ? "That file is too big." : "That didn't work. Try again."));
}

/** The real thing: `/api/organisations/[clientId]/employees/[employeeId]/files`. */
export function filesApi(companyId: string, employeeId: string, changed: () => void): FilesApi {
  const base = `/api/organisations/${encodeURIComponent(companyId)}/employees/${encodeURIComponent(employeeId)}/files`;
  return {
    add: async (file) => {
      const body = new FormData();
      body.set("file", file);
      await must(await fetch(base, { method: "POST", body }));
    },
    remove: async (id) => must(await fetch(`${base}/${encodeURIComponent(id)}`, { method: "DELETE" })),
    href: (id) => `${base}/${encodeURIComponent(id)}`,
    changed,
  };
}

const when = (at: string): string => new Date(at).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric", timeZone: "Australia/Sydney" });

/** Files (as Xero's): documents kept for an employee, with Upload files. `files` is null until the database has a place for them. */
export function FilesTab({ files, api, canEdit, say }: { files: EmployeeFileRow[] | null; api: FilesApi; canEdit: boolean; say: (msg: string) => void }) {
  const [uploading, setUploading] = useState(false);
  const [removing, setRemoving] = useState<EmployeeFileRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const remove = async () => {
    if (!removing) return;
    setBusy(true);
    setError("");
    try {
      await api.remove(removing.id);
      say(`${removing.name} is deleted.`);
      setRemoving(null);
      api.changed();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const button = (
    <button type="button" className="bbtn primary" onClick={() => setUploading(true)}>
      <Duo name="upload" size={16} line />
      Upload files
    </button>
  );

  return (
    <div className="edt-card">
      <div className="edt-card-h edt-head">
        <h3 className="edt-h4">
          <Tile icon="clip" tone="violet" />
          <span>
            Files <small>Only people who can open this business see them</small>
          </span>
        </h3>
        {canEdit && !!files?.length && button}
      </div>
      {files === null ? (
        <Empty icon={<Duo name="alert" size={26} line />} title="Files need a database update" text="Restart the app with npm run dev, or run npm run db:migrate, then reload this page." />
      ) : !files.length ? (
        <Empty icon={<Duo name="clip" size={26} line />} title="Your employee's files will live here" text={canEdit ? "Upload files like contracts, tax documents or certifications" : "Nothing has been uploaded yet"}>
          {canEdit && button}
        </Empty>
      ) : (
        <ul className="et-rows et-files">
          {files.map((f) => (
            <li key={f.id}>
              <span className="et-file-ic" aria-hidden="true">
                {f.name.split(".").pop()?.slice(0, 4).toUpperCase()}
              </span>
              <span className="et-row-text">
                <a href={api.href(f.id)} download={f.name}>
                  {f.name}
                </a>
                <small>
                  {fileSize(f.size)} · {f.by} · {when(f.at)}
                </small>
              </span>
              <a className="et-icon" href={api.href(f.id)} download={f.name} aria-label={`Download ${f.name}`}>
                <Duo name="download" size={18} line />
              </a>
              {canEdit && (
                <button type="button" className="et-icon" aria-label={`Delete ${f.name}`} onClick={() => (setError(""), setRemoving(f))}>
                  <Duo name="trash" size={17} line />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {uploading && <UploadDialog api={api} say={say} onClose={() => setUploading(false)} />}
      {removing && <Ask title={`Delete ${removing.name}?`} text="The file is deleted for good. This can't be undone." yes={busy ? "Deleting…" : "Delete"} busy={busy} error={error} onYes={remove} onClose={() => setRemoving(null)} />}
    </div>
  );
}

function UploadDialog({ api, say, onClose }: { api: FilesApi; say: (msg: string) => void; onClose: () => void }) {
  const [list, setList] = useState<File[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const take = (picked: FileList | null) => {
    if (!picked?.length) return;
    const good: File[] = [];
    const bad: string[] = [];
    for (const f of picked) {
      const c = checkFile(f.name, f.size);
      if (!c.ok) bad.push(c.error);
      else if (!list.some((x) => x.name === f.name && x.size === f.size)) good.push(f);
    }
    setList([...list, ...good]);
    setError(bad.join(" "));
    if (input.current) input.current.value = "";
  };
  /** One at a time; what went up stays up when a later one fails. */
  const upload = async () => {
    setError("");
    const left = [...list];
    let done = 0;
    while (left.length) {
      setBusy(left[0].name);
      try {
        await api.add(left[0]);
      } catch (err) {
        setError(`${left[0].name}: ${(err as Error).message}`);
        break;
      }
      left.shift();
      done++;
    }
    setBusy("");
    setList(left);
    if (done) {
      api.changed();
      say(done === 1 ? "The file is uploaded." : `${done} files are uploaded.`);
    }
    if (!left.length) onClose();
  };

  return (
    <Dialog
      title="Upload employee files"
      onClose={onClose}
      busy={!!busy}
      foot={
        <>
          <button type="button" className="bbtn" disabled={!!busy} onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="bbtn primary" disabled={!!busy || !list.length} onClick={upload}>
            {busy ? "Uploading…" : "Upload"}
          </button>
        </>
      }
    >
      <div className="et-form">
        <Problem error={error} />
        <div
          className={`et-drop${over ? " over" : ""}`}
          onDragOver={(ev) => (ev.preventDefault(), setOver(true))}
          onDragLeave={() => setOver(false)}
          onDrop={(ev) => (ev.preventDefault(), setOver(false), !busy && take(ev.dataTransfer.files))}
        >
          <Duo name="upload" size={26} line />
          <b>Select, or drag and drop your files</b>
          <button type="button" className="bbtn" disabled={!!busy} onClick={() => input.current?.click()}>
            Upload from device
          </button>
          <small>{FILE_MAX_BYTES / 1024 / 1024} MB max per file. PDF, pictures, Word or Excel.</small>
          <input ref={input} type="file" multiple accept={FILE_ACCEPT} className="sr" tabIndex={-1} aria-label="Files" onChange={(ev) => take(ev.target.files)} />
        </div>
        {list.length > 0 && (
          <ul className="et-rows">
            {list.map((f) => (
              <li key={f.name + f.size}>
                <span className="et-row-text">
                  <b>{f.name}</b>
                  <small>{busy === f.name ? "Uploading…" : fileSize(f.size)}</small>
                </span>
                <button type="button" className="et-icon" aria-label={`Take ${f.name} off the list`} disabled={!!busy} onClick={() => setList(list.filter((x) => x !== f))}>
                  <Duo name="x" size={17} stroke={2} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Dialog>
  );
}
