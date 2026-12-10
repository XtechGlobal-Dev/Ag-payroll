/** Files on an employee's page: what may be uploaded. Pure, so the page and the server check the same way. */

/** 4 MB: a hosted server refuses a request over about 4.5 MB. */
export const FILE_MAX_BYTES = 4 * 1024 * 1024;
const TYPES: Record<string, string> = {
  pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", gif: "image/gif", bmp: "image/bmp", tif: "image/tiff", tiff: "image/tiff",
  doc: "application/msword", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", xls: "application/vnd.ms-excel", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt: "application/vnd.ms-powerpoint", pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation", csv: "text/csv", txt: "text/plain", rtf: "application/rtf",
  odt: "application/vnd.oasis.opendocument.text", ods: "application/vnd.oasis.opendocument.spreadsheet", eml: "message/rfc822", msg: "application/vnd.ms-outlook",
};
export const FILE_ACCEPT = Object.keys(TYPES)
  .map((x) => `.${x}`)
  .join(",");

export interface EmployeeFileRow {
  id: string;
  name: string;
  size: number;
  by: string;
  /** ISO. */
  at: string;
}

/** A file's safe name and type, or why it can't be kept. The type comes from the name, never from the browser. */
export function checkFile(rawName: string, size: number): { ok: true; name: string; type: string } | { ok: false; error: string } {
  // the last part of any path, without control characters or the ones a file name can't have
  const name = (rawName.split(/[\\/]/).pop() ?? "")
    .replace(/[\u0000-\u001f\u007f<>:"|?*]/g, "")
    .trim()
    .slice(-120);
  const type = TYPES[/\.([a-z0-9]+)$/i.exec(name)?.[1].toLowerCase() ?? ""];
  if (!type) return { ok: false, error: `${name || "That file"} isn't a kind of file that can be kept. Use a PDF, a picture, or a Word or Excel file.` };
  if (!(size > 0)) return { ok: false, error: `${name} is empty.` };
  if (size > FILE_MAX_BYTES) return { ok: false, error: `${name} is over ${FILE_MAX_BYTES / 1024 / 1024} MB.` };
  return { ok: true, name, type };
}

export const fileSize = (n: number): string => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
