import { liveStatus } from "@server/auth/session";

/**
 * GET /auth/status — is this browser still signed in, and as whom. Asked by every open Payroll tab
 * (`components/shell/SessionWatch.tsx`) so signing out — here, in Accountant Genie, or by the session ending
 * there — shows in every tab within seconds. Never renews anything (session.ts, `liveStatus`).
 */
export const dynamic = "force-dynamic";

export async function GET() {
  return new Response(JSON.stringify(await liveStatus()), {
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}
