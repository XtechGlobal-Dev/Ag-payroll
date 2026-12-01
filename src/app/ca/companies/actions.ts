"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@server/auth/dal";
import { companyInviteEmail, sendEmail } from "@server/auth/email";
import { generateTempPassword, hashPassword, passwordProblems } from "@server/auth/password";
import { createCompanyWithUser, resetCompanyTempPassword } from "@server/auth/users";
import { cleanEmail, cleanText, isEmail, normaliseAbn } from "@server/auth/validation";
import type { FormState } from "@/lib/form-state";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** CA adds a client company. Its first login gets a temporary password by email and must change it on first sign in. */
export async function addCompanyAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const ca = await requireUser(["ca"]);
  const companyName = cleanText(formData.get("companyName"));
  const abnRaw = cleanText(formData.get("abn"), 20);
  const contactName = cleanText(formData.get("contactName"));
  const email = cleanEmail(formData.get("email"));
  // Optional: the CA sets the temporary password themselves ("Set the temporary password myself" ticked).
  const setOwn = formData.get("setPassword") === "on";
  const ownPassword = setOwn ? String(formData.get("tempPassword") ?? "") : "";
  const values = { companyName, abn: abnRaw, contactName, email, ...(setOwn ? { setPassword: "on" } : {}) };

  const fieldErrors: Record<string, string[]> = {};
  if (companyName.length < 2) fieldErrors.companyName = ["Enter the company's name."];
  const abn = abnRaw ? normaliseAbn(abnRaw) : null;
  if (abnRaw && !abn) fieldErrors.abn = ["That ABN is not valid. It has 11 digits and must pass the ATO check."];
  if (contactName.length < 2) fieldErrors.contactName = ["Enter the name of the person who will sign in."];
  if (!isEmail(email)) fieldErrors.email = ["Enter a valid email address."];
  if (setOwn) {
    const problems = ownPassword ? passwordProblems(ownPassword) : ["Enter a temporary password, or untick the box to have one made for you."];
    if (ownPassword && ownPassword.trim() !== ownPassword) problems.push("No spaces at the start or end.");
    if (problems.length) fieldErrors.tempPassword = problems;
  }
  if (Object.keys(fieldErrors).length) return { fieldErrors, values };

  const tempPassword = setOwn ? ownPassword : generateTempPassword();
  const created = await createCompanyWithUser({ caId: ca.id, companyName, abn, contactName, email, passwordHash: await hashPassword(tempPassword) });
  if (!created) return { fieldErrors: { email: ["This email already has a TAXUP account. Use a different email for this company."] }, values };

  const { delivered } = await sendEmail(companyInviteEmail({ to: email, contactName, companyName, caName: ca.name, firmName: ca.firmName, tempPassword }));
  revalidatePath("/ca/companies");
  if (!delivered) {
    return { notice: `${companyName} added. Email isn't set up yet, so nothing was sent. Give ${contactName} these sign-in details:`, reveal: { email, password: tempPassword } };
  }
  return { notice: `${companyName} added. Sign-in details${setOwn ? ", with the password you set," : ""} were emailed to ${email}.` };
}

/** New temporary password for a company that has not signed in yet (for example the first one expired). */
export async function resendInviteAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const ca = await requireUser(["ca"]);
  const companyId = String(formData.get("companyId") ?? "");
  if (!UUID.test(companyId)) return { error: "Company not found." };

  const tempPassword = generateTempPassword();
  const sent = await resetCompanyTempPassword(ca.id, companyId, await hashPassword(tempPassword));
  if (!sent) return { error: "Nothing to resend: this company has already set its own password." };

  const { delivered } = await sendEmail(companyInviteEmail({ to: sent.email, contactName: sent.name, companyName: sent.companyName, caName: ca.name, firmName: ca.firmName, tempPassword }));
  revalidatePath("/ca/companies");
  if (!delivered) return { notice: "New temporary password (email isn't set up, so nothing was sent):", reveal: { email: sent.email, password: tempPassword } };
  return { notice: `New sign-in details sent to ${sent.email}.` };
}
