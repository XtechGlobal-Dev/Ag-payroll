import { COOKIE, LIMITS } from "@server/auth/constants";
import { AgUnavailable, agEndpoints } from "@server/auth/oidc";
import { authorizeUrl, newAuthRequest, safeReturnTo } from "@server/auth/oidc-core";
import { getSessionUser } from "@server/auth/session";
import { sign } from "@server/auth/tokens";
import { agEnv, authEnv } from "@server/config/env";
import { problemPage, redirectTo } from "../_lib/respond";

/**
 * GET /auth/login — sign in with Accountant Genie. Already signed in here: straight on. Otherwise to
 * Accountant Genie's /oauth/authorize with a fresh state, nonce and PKCE challenge, kept in a signed
 * 10-minute cookie for /auth/callback. When Accountant Genie already has the person signed in, they are
 * back in a moment without seeing a sign-in page — one login, as with Xero's apps.
 */
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const returnTo = safeReturnTo(new URL(request.url).searchParams.get("returnTo"));
  if (await getSessionUser()) return redirectTo(returnTo);

  let endpoint: string;
  try {
    endpoint = (await agEndpoints()).authorization_endpoint;
  } catch (error) {
    console.error("[auth] login:", (error as Error).message);
    if (error instanceof AgUnavailable) return problemPage("Accountant Genie isn't answering", "Payroll signs you in through Accountant Genie, which can't be reached right now. Try again in a moment.", 503);
    throw error;
  }

  const req = newAuthRequest();
  const response = redirectTo(authorizeUrl(endpoint, { clientId: agEnv.clientId, redirectUri: agEnv.redirectUri, state: req.state, nonce: req.nonce, challenge: req.challenge }));
  const flow = sign({ state: req.state, nonce: req.nonce, verifier: req.verifier, returnTo }, LIMITS.oidcFlowMinutes);
  const secure = authEnv.secureCookies ? "; Secure" : "";
  response.headers.append("set-cookie", `${COOKIE.oidc}=${flow}; Path=/auth; Max-Age=${LIMITS.oidcFlowMinutes * 60}; HttpOnly; SameSite=Lax${secure}`);
  return response;
}
