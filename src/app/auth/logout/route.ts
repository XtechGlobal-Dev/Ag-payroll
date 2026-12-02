import { agEndpoints } from "@server/auth/oidc";
import { endSessionUrl } from "@server/auth/oidc-core";
import { deleteSession } from "@server/auth/session";
import { agEnv } from "@server/config/env";
import { redirectTo } from "../_lib/respond";

/**
 * POST /auth/logout — "Sign out". Ends the Payroll session, then sends the person to Accountant Genie's
 * end-session with the id_token as proof, so Accountant Genie signs out too and tells every other app
 * (one login, one logout). POST only, so a link or image elsewhere cannot sign anyone out.
 */
export const dynamic = "force-dynamic";

export async function POST() {
  const idToken = await deleteSession();
  if (!idToken) return redirectTo("/", 303);
  try {
    const { end_session_endpoint } = await agEndpoints();
    return redirectTo(endSessionUrl(end_session_endpoint, { idTokenHint: idToken, postLogoutRedirectUri: agEnv.postLogoutUri }), 303);
  } catch (error) {
    // Payroll's own session is gone either way; Accountant Genie's ends when it can be reached.
    console.error("[auth] logout: Accountant Genie unreachable:", (error as Error).message);
    return redirectTo("/", 303);
  }
}
