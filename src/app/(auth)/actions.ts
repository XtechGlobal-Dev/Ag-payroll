"use server";

import { redirect } from "next/navigation";
import { HOME_FOR, LIMITS } from "@server/auth/constants";
import { requireUser } from "@server/auth/dal";
import { otpEmail, sendEmail } from "@server/auth/email";
import { issueOtp, OTP_MESSAGE, verifyOtp, type IssueResult, type OtpPurpose } from "@server/auth/otp";
import { burnPasswordCheck, hashPassword, passwordProblems, verifyPassword } from "@server/auth/password";
import { clearOtpFlow, consumePasswordReset, createSession, deleteSession, getOtpFlow, setOtpFlow, startPasswordReset } from "@server/auth/session";
import { clearFailedLogins, createCa, findUserByEmail, findUserById, markEmailVerified, recordFailedLogin, setOwnPassword } from "@server/auth/users";
import { cleanEmail, cleanOtp, cleanText, isEmail } from "@server/auth/validation";
import type { FormState } from "@/lib/form-state";

const BAD_LOGIN = "Email or password is incorrect.";

async function sendOtp(userId: string, email: string, purpose: OtpPurpose): Promise<IssueResult> {
  const result = await issueOtp(userId, purpose);
  if (result.ok) await sendEmail(otpEmail(email, result.code, purpose));
  return result;
}

function newPasswordErrors(password: string, confirm: string): Record<string, string[]> {
  const errors: Record<string, string[]> = {};
  const problems = passwordProblems(password);
  if (problems.length) errors.password = problems;
  if (password !== confirm) errors.confirm = ["Passwords do not match."];
  return errors;
}

const hasErrors = (e: Record<string, string[]>) => Object.keys(e).length > 0;

/* ---------- sign up (CA only) ---------- */

export async function signupAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const name = cleanText(formData.get("name"));
  const firmName = cleanText(formData.get("firmName"));
  const email = cleanEmail(formData.get("email"));
  const password = String(formData.get("password") ?? "");
  const values = { name, firmName, email };

  const fieldErrors = newPasswordErrors(password, String(formData.get("confirm") ?? ""));
  if (name.length < 2) fieldErrors.name = ["Enter your full name."];
  if (firmName.length < 2) fieldErrors.firmName = ["Enter your practice or firm name."];
  if (!isEmail(email)) fieldErrors.email = ["Enter a valid email address."];
  if (hasErrors(fieldErrors)) return { fieldErrors, values };

  const id = await createCa({ name, firmName, email, passwordHash: await hashPassword(password) });
  if (!id) return { fieldErrors: { email: ["An account with this email already exists. Sign in, or use Forgot password."] }, values };

  await sendOtp(id, email, "verify_email");
  await setOtpFlow({ email, purpose: "verify_email" });
  redirect("/verify-email");
}

/* ---------- login ---------- */

export async function loginAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const email = cleanEmail(formData.get("email"));
  const password = String(formData.get("password") ?? "");
  const values = { email };
  if (!isEmail(email) || !password) return { error: "Enter your email and password.", values };

  const user = await findUserByEmail(email);
  if (!user) {
    await burnPasswordCheck(password);
    return { error: BAD_LOGIN, values };
  }
  if (user.locked) return { error: `Too many wrong passwords. Try again in ${LIMITS.lockMinutes} minutes, or reset your password.`, values };
  if (!(await verifyPassword(password, user.password_hash))) {
    await recordFailedLogin(user.id);
    return { error: BAD_LOGIN, values };
  }
  if (user.status === "suspended") return { error: "This account is suspended. Contact TAXUP support.", values };
  if (user.must_change_password && user.temp_password_expired) {
    return { error: "Your temporary password has expired. Ask your accountant to send you a new one.", values };
  }
  await clearFailedLogins(user.id);

  // A CA proves the email before the first session. (Company users prove it by using the emailed temporary password.)
  if (user.role === "ca" && !user.email_verified) {
    await sendOtp(user.id, user.email, "verify_email");
    await setOtpFlow({ email: user.email, purpose: "verify_email" });
    redirect("/verify-email");
  }

  await createSession(user.id);
  redirect(user.must_change_password ? "/change-password" : HOME_FOR[user.role]);
}

/* ---------- OTP screens ---------- */

export async function verifyEmailAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const flow = await getOtpFlow("verify_email");
  if (!flow) return { error: "This screen has timed out. Sign in again to get a new code." };
  const code = cleanOtp(formData.get("code"));
  if (code.length !== 6) return { fieldErrors: { code: ["Enter the 6-digit code."] } };

  const user = await findUserByEmail(flow.email);
  if (!user) return { fieldErrors: { code: [OTP_MESSAGE.expired] } };
  const result = await verifyOtp(user.id, "verify_email", code);
  if (result !== "ok") return { fieldErrors: { code: [OTP_MESSAGE[result]] } };

  await markEmailVerified(user.id);
  await clearOtpFlow();
  await createSession(user.id);
  redirect(HOME_FOR[user.role]);
}

export async function verifyResetOtpAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const flow = await getOtpFlow("reset_password");
  if (!flow) return { error: "This screen has timed out. Start again from Forgot password." };
  const code = cleanOtp(formData.get("code"));
  if (code.length !== 6) return { fieldErrors: { code: ["Enter the 6-digit code."] } };

  // Unknown emails get the same answer as a wrong code, so this screen does not reveal who has an account.
  const user = await findUserByEmail(flow.email);
  if (!user || user.status !== "active") return { fieldErrors: { code: [OTP_MESSAGE.wrong] } };
  const result = await verifyOtp(user.id, "reset_password", code);
  if (result !== "ok") return { fieldErrors: { code: [OTP_MESSAGE[result]] } };

  await clearOtpFlow();
  await startPasswordReset(user.id);
  redirect("/reset-password");
}

export async function resendOtpAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const purpose: OtpPurpose = formData.get("purpose") === "reset_password" ? "reset_password" : "verify_email";
  const flow = await getOtpFlow(purpose);
  if (!flow) return { error: "This screen has timed out. Start again." };

  const user = await findUserByEmail(flow.email);
  const eligible = user && user.status === "active" && (purpose === "reset_password" || !user.email_verified);
  if (eligible) {
    const result = await sendOtp(user.id, user.email, purpose);
    if (!result.ok) return { error: `Please wait ${result.retryAfter} seconds before asking for another code.` };
  }
  return { notice: "A new code is on its way. Check your email." };
}

/* ---------- forgot / reset password ---------- */

export async function forgotPasswordAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const email = cleanEmail(formData.get("email"));
  if (!isEmail(email)) return { fieldErrors: { email: ["Enter a valid email address."] }, values: { email } };

  const user = await findUserByEmail(email);
  if (user && user.status === "active") await sendOtp(user.id, user.email, "reset_password");
  // Same next screen whether or not the email has an account.
  await setOtpFlow({ email, purpose: "reset_password" });
  redirect("/forgot-password/verify");
}

export async function resetPasswordAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const password = String(formData.get("password") ?? "");
  const fieldErrors = newPasswordErrors(password, String(formData.get("confirm") ?? ""));
  if (hasErrors(fieldErrors)) return { fieldErrors };

  const passwordHash = await hashPassword(password);
  const userId = await consumePasswordReset();
  if (!userId) return { error: "This reset has expired. Start again from Forgot password." };

  await setOwnPassword(userId, passwordHash);
  await markEmailVerified(userId);
  redirect("/login?reset=1");
}

/* ---------- signed in ---------- */

/** Change password; also the forced first step for a company that signed in with a temporary password. */
export async function changePasswordAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const me = await requireUser(undefined, { allowTempPassword: true });
  const current = String(formData.get("current") ?? "");
  const password = String(formData.get("password") ?? "");

  const fieldErrors = newPasswordErrors(password, String(formData.get("confirm") ?? ""));
  if (password && password === current) fieldErrors.password = ["Choose a password different from the current one."];
  const row = await findUserById(me.id);
  if (!row || !(await verifyPassword(current, row.password_hash))) fieldErrors.current = ["Your current password is not right."];
  if (hasErrors(fieldErrors)) return { fieldErrors };

  await setOwnPassword(me.id, await hashPassword(password)); // signs out every device…
  await markEmailVerified(me.id);
  await createSession(me.id); // …then signs this one back in
  redirect(HOME_FOR[me.role]);
}

export async function logoutAction(): Promise<void> {
  await deleteSession();
  redirect("/login");
}
