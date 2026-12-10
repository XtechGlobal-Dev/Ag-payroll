"use server";

import { revalidatePath } from "next/cache";
import { hashPassword, passwordMatches } from "@server/auth/tokens";
import { inviteForLink } from "@server/onboard/link";
import { onboardSignedIn, startOnboardSession } from "@server/onboard/session";
import {
  activateInState,
  checkActivation,
  checkOnboardAll,
  checkOnboardStep,
  EMPTY_DRAFT,
  isOnboardStep,
  publicValues,
  saveDraftInState,
  SIGNIN_LOCK_MINUTES,
  SIGNIN_TRIES,
  STEP_FIELDS,
  submitOnboardInState,
  todayIso,
  withStep,
  type AppState,
  type Invite,
  type OnboardStep,
} from "@server/payroll";
import { saveState } from "@server/store/payrun-store";

/**
 * An invited person's own actions, from their self-onboarding link (/onboard/<business>/<invite>/<secret>). They
 * have no Accountant Genie sign-in: the link's secret finds the invite (checked again on every call,
 * server/onboard/link.ts), and the password they chose on "Activate your account" opens it in each browser (a
 * signed cookie, 12 hours, server/onboard/session.ts). A step is saved only for a browser with that session, and
 * nothing is taken once they have sent their details.
 */
export interface OnboardAnswer {
  ok: boolean;
  /** Shown above the form, or as the red note at the foot of the window. */
  error?: string;
  fieldErrors?: Record<string, string[]>;
  /** Their answers so far (the TFN and account numbers cut to three digits), and the steps saved. */
  values?: Record<string, string>;
  done?: OnboardStep[];
  /** "Submit" found a step that needs fixing: go back to it. */
  step?: OnboardStep;
}

/** Said for every link that opens nothing, whatever the reason, so the answer tells a stranger nothing. */
const GONE = "This link doesn't work any more. Ask the person who invited you for a new one.";
const SIGNED_OUT = "For your security, enter your password again. Reload the page.";
const SAVE_FAILED = "We couldn't save your details. Please try again later.";

async function openInvite(formData: FormData): Promise<{ org: string; state: AppState; invite: Invite } | null> {
  const org = String(formData.get("org") ?? "");
  const found = await inviteForLink(org, String(formData.get("invite") ?? ""), String(formData.get("secret") ?? ""));
  return found && !found.invite.answers ? { org, ...found } : null;
}

/** What the form starts from once the link is open: the invite's names and the phone they gave, then what they saved. The email is always the invite's (it is locked on the form). */
function startValues(invite: Invite): Record<string, string> {
  return { first: invite.first, last: invite.last, mobile: invite.account?.phone ?? "", ...publicValues((invite.draft ?? EMPTY_DRAFT).values), email: invite.email };
}

/** "Activate your account", the link's first screen: keep the password (hashed) and phone, and open the link here. */
export async function activateOnboardAction(formData: FormData): Promise<OnboardAnswer> {
  const found = await openInvite(formData);
  if (!found) return { ok: false, error: GONE };
  if (found.invite.account) return { ok: false, error: "This account is already activated. Reload the page and enter your password." };
  const checked = checkActivation({ password: formData.get("password"), phone: formData.get("phone"), agree: formData.get("agree") });
  if (!checked.ok) return { ok: false, fieldErrors: checked.fieldErrors };
  const invite = activateInState(found.state, found.invite.id, { hash: hashPassword(checked.password), phone: checked.phone, at: new Date().toISOString() });
  if (!invite) return { ok: false, error: GONE };
  await saveState(found.org, found.state, "self-onboarding");
  await startOnboardSession(invite.id);
  return { ok: true, values: startValues(invite), done: invite.draft?.done ?? [] };
}

/** Back on an activated link in another browser: the password opens it. Five wrong tries in a row lock it for 15 minutes. */
export async function signInOnboardAction(formData: FormData): Promise<OnboardAnswer> {
  const found = await openInvite(formData);
  if (!found?.invite.account) return { ok: false, error: GONE };
  const { invite } = found;
  const account = invite.account!;
  const now = Date.now();
  if (account.lockedUntil && Date.parse(account.lockedUntil) > now) {
    const mins = Math.ceil((Date.parse(account.lockedUntil) - now) / 60_000);
    return { ok: false, error: `Too many wrong passwords. Try again in ${mins} ${mins === 1 ? "minute" : "minutes"}.` };
  }
  const password = String(formData.get("password") ?? "");
  if (!password) return { ok: false, fieldErrors: { password: ["Password is required"] } };
  if (!passwordMatches(password, account.hash)) {
    const fails = (account.fails ?? 0) + 1;
    const locked = fails >= SIGNIN_TRIES;
    invite.account = { hash: account.hash, phone: account.phone, at: account.at, ...(locked ? { lockedUntil: new Date(now + SIGNIN_LOCK_MINUTES * 60_000).toISOString() } : { fails }) };
    await saveState(found.org, found.state, "self-onboarding");
    return locked ? { ok: false, error: `Too many wrong passwords. Try again in ${SIGNIN_LOCK_MINUTES} minutes.` } : { ok: false, fieldErrors: { password: ["That password isn't right"] } };
  }
  if (account.fails || account.lockedUntil) {
    invite.account = { hash: account.hash, phone: account.phone, at: account.at };
    await saveState(found.org, found.state, "self-onboarding");
  }
  await startOnboardSession(invite.id);
  return { ok: true, values: startValues(invite), done: invite.draft?.done ?? [] };
}

/** "Save and next" (or "Save and review") on a step: check it and keep it on the invite, so they can stop and come back. */
export async function saveOnboardStepAction(formData: FormData): Promise<OnboardAnswer> {
  const found = await openInvite(formData);
  if (!found) return { ok: false, error: GONE };
  if (!(await onboardSignedIn(found.invite.id))) return { ok: false, error: SIGNED_OUT };
  const step = formData.get("step");
  if (!isOnboardStep(step)) return { ok: false, error: SAVE_FAILED };

  const draft = found.invite.draft ?? EMPTY_DRAFT;
  const raw = Object.fromEntries(STEP_FIELDS[step].map((f) => [f, String(formData.get(f) ?? "")]));
  // the email is locked on the form ("Your invite was sent here"): whatever is posted, it stays the invite's
  if (step === "personal" && found.invite.email) raw.email = found.invite.email;
  const checked = checkOnboardStep(step, raw, todayIso(), draft.values);
  if (!checked.ok) return { ok: false, fieldErrors: checked.fieldErrors };

  const next = withStep(draft, step, checked.values);
  if (!saveDraftInState(found.state, found.invite.id, next)) return { ok: false, error: GONE };
  try {
    await saveState(found.org, found.state, "self-onboarding");
  } catch (error) {
    console.error("[payroll] saving a self-onboarding step failed", error);
    return { ok: false, error: SAVE_FAILED };
  }
  return { ok: true, values: publicValues(next.values), done: next.done };
}

/** "Submit" on the Review: everything saved is checked once more, then it goes to the firm. */
export async function submitOnboardAction(formData: FormData): Promise<OnboardAnswer> {
  const found = await openInvite(formData);
  if (!found) return { ok: false, error: GONE };
  if (!(await onboardSignedIn(found.invite.id))) return { ok: false, error: SIGNED_OUT };
  // the Review's declaration ("…true and correct") is ticked before anything is sent; the page asks for it first
  if (formData.get("declared") !== "yes") return { ok: false, error: "Tick the declaration before you submit." };
  const checked = checkOnboardAll(found.invite.draft ?? EMPTY_DRAFT, todayIso());
  if (!checked.ok) return { ok: false, step: checked.step, fieldErrors: checked.fieldErrors, error: "Some of your details need fixing before you can submit." };
  if (!submitOnboardInState(found.state, found.invite.id, checked.answers)) return { ok: false, error: GONE };
  try {
    await saveState(found.org, found.state, "self-onboarding");
  } catch (error) {
    console.error("[payroll] sending self-onboarding details failed", error);
    return { ok: false, error: SAVE_FAILED };
  }
  revalidatePath(`/o/${found.org}/employees`);
  revalidatePath("/o/[clientId]/employees/onboarding/[inviteId]", "page");
  return { ok: true };
}
