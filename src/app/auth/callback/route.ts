import { cookies } from "next/headers";
import { COOKIE } from "@server/auth/constants";
import { AgUnavailable, checkIdToken, exchangeCode } from "@server/auth/oidc";
import { safeReturnTo } from "@server/auth/oidc-core";
import { createSession } from "@server/auth/session";
import { safeEqual, unsign } from "@server/auth/tokens";
import { agEnv } from "@server/config/env";
import { problemPage, redirectTo } from "../_lib/respond";

/**
 * GET /auth/callback — Accountant Genie sends the person back here with a one-minute code. Checks it is the
 * answer to the request this browser started (state, issuer), swaps the code (with the PKCE verifier and
 * Payroll's secret, server to server), checks the id_token (signature, audience, nonce) and starts a Payroll
 * session tied to the Accountant Genie session it came from.
 */
export const dynamic = "force-dynamic";

const RETRY = "Start again from Payroll. If it keeps happening, sign out of Accountant Genie and back in.";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const jar = await cookies();
  const flow = unsign<{ state: string; nonce: string; verifier: string; returnTo: string }>(jar.get(COOKIE.oidc)?.value);
  jar.delete({ name: COOKIE.oidc, path: "/auth" });

  const error = url.searchParams.get("error");
  if (error) return problemPage("Sign-in didn't finish", `Accountant Genie answered "${error}". ${RETRY}`);

  const state = url.searchParams.get("state") ?? "";
  const code = url.searchParams.get("code");
  if (!flow || !code || !safeEqual(state, flow.state)) {
    return problemPage("This sign-in link has expired", "It was opened too late or in another tab. Start again from Payroll.");
  }
  // RFC 9207: the answer must come from the Accountant Genie we asked.
  const iss = url.searchParams.get("iss");
  if (iss && iss.replace(/\/+$/, "") !== agEnv.issuer) return problemPage("Sign-in didn't finish", `The answer came from an unexpected address. ${RETRY}`);

  try {
    const result = await exchangeCode(code, flow.verifier);
    if (!result.ok) return problemPage("Sign-in didn't finish", `Accountant Genie refused the sign-in (${result.error}). ${RETRY}`);
    const claims = await checkIdToken(result.tokens.id_token, flow.nonce);
    if (!claims) return problemPage("Sign-in didn't finish", `Accountant Genie's answer could not be verified. ${RETRY}`);
    await createSession(result.tokens, claims);
  } catch (err) {
    console.error("[auth] callback:", (err as Error).message);
    if (err instanceof AgUnavailable) return problemPage("Accountant Genie isn't answering", "It couldn't be reached to finish signing you in. Try again in a moment.", 503);
    throw err;
  }
  return redirectTo(safeReturnTo(flow.returnTo));
}
