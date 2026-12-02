import { checkLogoutToken } from "@server/auth/oidc";
import { endSessionsForAgSid } from "@server/auth/session";

/**
 * POST /auth/backchannel-logout — Accountant Genie, server to server, saying one of its sessions ended
 * (sign-out, password reset, deactivation, suspension…). Every Payroll session that came from it ends now.
 * The request carries no cookie: it is trusted only because the logout token is signed by Accountant Genie
 * for this app (OpenID Connect Back-Channel Logout 1.0).
 */
export const dynamic = "force-dynamic";

const reply = (status: number, body: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

export async function POST(request: Request) {
  const form = new URLSearchParams(await request.text());
  const token = form.get("logout_token");
  if (!token) return reply(400, { error: "invalid_request" });
  const sid = await checkLogoutToken(token).catch(() => null);
  if (!sid) return reply(400, { error: "invalid_request" });
  await endSessionsForAgSid(sid);
  return reply(200);
}
