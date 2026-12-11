"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { hashPassword, passwordMatches } from "@server/auth/tokens";
import { endStaffSession, staffForLink, staffSignedIn, startStaffSession } from "@server/onboard/staff";
import { applyPortal, checkPassword, SIGNIN_LOCK_MINUTES, SIGNIN_TRIES, todayIso } from "@server/payroll";
import { findOrganisation } from "@server/store/org-store";
import { saveState } from "@server/store/payrun-store";
import type { FormState } from "@/lib/form-state";
import type { OnboardAnswer } from "./onboard-actions";

/**
 * An employee's own actions in the staff portal (/staff/<business>/<employee>/<secret>). The link's secret finds them
 * (checked again on every call), and all but the first two need the browser signed in with their password
 * (server/onboard/staff.ts). What they may change is in server/payroll/portal.ts.
 */
interface Link {
  org: string;
  employee: string;
  secret: string;
}
const GONE = "This link doesn't work any more. Ask your employer for a new one.";
const SIGNED_OUT = "For your security, enter your password again. Reload the page.";
const SAVE_FAILED = "That wasn't saved. Please try again later.";
const BY = "staff-portal";

const openForm = (d: FormData) => staffForLink(String(d.get("org") ?? ""), String(d.get("employee") ?? ""), String(d.get("secret") ?? ""));

/** The first visit: they choose a password. */
export async function activateStaffAction(formData: FormData): Promise<OnboardAnswer> {
  const found = await openForm(formData);
  if (!found) return { ok: false, error: GONE };
  if (found.access.hash) return { ok: false, error: "You have a password already. Reload the page and enter it." };
  const checked = checkPassword(formData.get("password"));
  if (!checked.ok) return { ok: false, fieldErrors: checked.fieldErrors };
  const org = String(formData.get("org"));
  const { keyHash, on, by } = found.access;
  const today = todayIso();
  const access = { keyHash, on, by, hash: hashPassword(checked.password), at: today, seen: today };
  found.employee.rec = { ...found.employee.rec, portal: access };
  await saveState(org, found.state, BY);
  await startStaffSession(org, found.employee.id, access);
  return { ok: true };
}

/** Back again: the password opens it. Five wrong tries in a row lock it for 15 minutes. */
export async function signInStaffAction(formData: FormData): Promise<OnboardAnswer> {
  const found = await openForm(formData);
  if (!found?.access.hash) return { ok: false, error: GONE };
  const { state, employee, access } = found;
  const org = String(formData.get("org"));
  const now = Date.now();
  if (access.lockedUntil && Date.parse(access.lockedUntil) > now) {
    const mins = Math.ceil((Date.parse(access.lockedUntil) - now) / 60_000);
    return { ok: false, error: `Too many wrong passwords. Try again in ${mins} ${mins === 1 ? "minute" : "minutes"}.` };
  }
  const password = String(formData.get("password") ?? "");
  if (!password) return { ok: false, fieldErrors: { password: ["Password is required"] } };
  const { fails, lockedUntil: _was, ...rest } = access;
  const right = password.length <= 200 && passwordMatches(password, access.hash!);
  const locked = !right && (fails ?? 0) + 1 >= SIGNIN_TRIES;
  const next = right ? { ...rest, seen: todayIso() } : locked ? { ...rest, lockedUntil: new Date(now + SIGNIN_LOCK_MINUTES * 60_000).toISOString() } : { ...rest, fails: (fails ?? 0) + 1 };
  if (JSON.stringify(next) !== JSON.stringify(access)) {
    employee.rec = { ...employee.rec, portal: next };
    await saveState(org, state, BY);
  }
  if (!right) return locked ? { ok: false, error: `Too many wrong passwords. Try again in ${SIGNIN_LOCK_MINUTES} minutes.` } : { ok: false, fieldErrors: { password: ["That password isn't right"] } };
  await startStaffSession(org, employee.id, next);
  return { ok: true };
}

export async function signOutStaffAction(): Promise<void> {
  await endStaffSession();
}

/** One change on their page: leave, a timesheet, their details, or an answer to someone they approve. */
export async function staffAction(link: Link, op: string, data: unknown): Promise<FormState & { id?: string }> {
  const org = String(link?.org ?? "");
  const found = await staffForLink(org, String(link?.employee ?? ""), String(link?.secret ?? ""));
  if (!found) return { error: GONE };
  if (!(await staffSignedIn(org, found.employee.id, found.access))) return { error: SIGNED_OUT };
  // an archived business is view only, for its staff too
  if ((await findOrganisation(org))?.archived) return { error: "This business is closed, so nothing can be sent in. Ask your employer." };
  const done = applyPortal(found.state, found.employee.id, String(op), data, { today: todayIso(), now: new Date().toISOString(), newId: randomUUID });
  if (!done.ok) return { error: done.error, fieldErrors: done.fieldErrors };
  try {
    await saveState(org, found.state, BY);
  } catch (error) {
    console.error("[payroll] saving a staff portal change failed", error);
    return { error: SAVE_FAILED };
  }
  revalidatePath("/staff/[clientId]/[employeeId]/[secret]", "page");
  for (const page of ["", "/employees", "/leave", "/timesheets", "/pay-runs"]) revalidatePath(`/o/${org}${page}`);
  revalidatePath("/o/[clientId]/employees/[employeeId]", "page");
  revalidatePath("/o/[clientId]/timesheets/[sheetId]", "page");
  return { notice: done.notice, ...(done.id ? { id: done.id } : {}) };
}
