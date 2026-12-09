"use server";

import { revalidatePath } from "next/cache";
import { inviteForLink } from "@server/onboard/link";
import { checkOnboard, ONBOARD_INPUTS, submitOnboardInState, todayIso } from "@server/payroll";
import { saveState } from "@server/store/payrun-store";
import type { FormState } from "@/lib/form-state";

/** Said for every link that opens nothing, whatever the reason, so the answer tells a stranger nothing. */
const GONE = "This link doesn't work any more. Ask the person who invited you for a new one.";

/**
 * "Send my details" on an invited person's own page (/onboard/…). They are not signed in: the link's secret is
 * what lets them in, and it is checked again here (server/onboard/link.ts). Everything they typed is checked
 * (server/payroll/onboard.ts) and kept on their invite for the firm to review. They send once; a second send
 * changes nothing. `notice: "sent"` is the page's cue to say thanks.
 */
export async function submitOnboardAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const org = String(formData.get("org") ?? "");
  const inviteId = String(formData.get("invite") ?? "");
  const found = await inviteForLink(org, inviteId, String(formData.get("secret") ?? ""));
  if (!found) return { error: GONE };
  if (found.invite.answers) return { notice: "sent" };

  const typed = Object.fromEntries(ONBOARD_INPUTS.map((f) => [f, String(formData.get(f) ?? "")]));
  const checked = checkOnboard(typed, todayIso());
  // what they typed is not sent back: the page still holds it
  if (!checked.ok) return { error: "Nothing was sent yet. Fix the fields marked below.", fieldErrors: checked.fieldErrors };

  if (!submitOnboardInState(found.state, inviteId, checked.answers)) return { error: GONE };
  await saveState(org, found.state, "self-onboarding");
  revalidatePath(`/o/${org}/employees`);
  revalidatePath("/o/[clientId]/employees/onboarding/[inviteId]", "page");
  return { notice: "sent" };
}
