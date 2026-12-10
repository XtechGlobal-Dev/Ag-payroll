import "server-only";
import { cookies } from "next/headers";
import { COOKIE } from "@server/auth/constants";
import { sign, unsign } from "@server/auth/tokens";

/**
 * An invited employee's session on their self-onboarding link: a signed cookie (12 hours, path /onboard) that says
 * this browser activated the invite or gave its password. It holds only the invite's id.
 */
const SESSION_HOURS = 12;

export async function onboardSignedIn(inviteId: string): Promise<boolean> {
  const jar = await cookies();
  return unsign<{ i: string }>(jar.get(COOKIE.onboard)?.value)?.i === inviteId;
}

export async function startOnboardSession(inviteId: string): Promise<void> {
  const jar = await cookies();
  jar.set(COOKIE.onboard, sign({ i: inviteId }, SESSION_HOURS * 60), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/onboard",
    maxAge: SESSION_HOURS * 3600,
  });
}
