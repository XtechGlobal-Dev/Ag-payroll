import type { Metadata } from "next";
import { inviteForLink } from "@server/onboard/link";
import { onboardSignedIn } from "@server/onboard/session";
import { EMPTY_DRAFT, publicValues, todayIso } from "@server/payroll";
import { OnboardDone, OnboardGone, SelfOnboardPage } from "@/components/onboard/SelfOnboardPage";

// never listed by a search engine, and the address (which holds the secret) is never passed on to a site it links to
export const metadata: Metadata = { title: "Employee onboarding", robots: { index: false, follow: false }, referrer: "no-referrer" };
export const dynamic = "force-dynamic";

/**
 * An invited person's own page (self-onboarding, Xero's flow). The link's secret finds the invite; the first visit
 * is "Activate your account" (a password and phone number), and another browser asks for that password. Their
 * answers are sent to a browser only once it is signed in. A link that opens nothing gets one plain answer; one
 * whose details have been sent only says they are done.
 */
export default async function OnboardRoute({ params }: { params: Promise<{ clientId: string; inviteId: string; secret: string }> }) {
  const { clientId, inviteId, secret } = await params;
  const found = await inviteForLink(clientId, inviteId, secret);
  if (!found) return <OnboardGone />;
  const { invite } = found;
  const business = invite.business || "your employer";
  if (invite.answers) return <OnboardDone first={invite.first} business={business} />;
  const open = !!invite.account && (await onboardSignedIn(invite.id));
  const c = invite.contact;
  return (
    <SelfOnboardPage
      gate={open ? null : invite.account ? "signin" : "activate"}
      org={clientId}
      invite={inviteId}
      secret={secret}
      business={business}
      first={invite.first}
      today={todayIso()}
      values={open ? { first: invite.first, last: invite.last, mobile: invite.account?.phone ?? "", ...publicValues((invite.draft ?? EMPTY_DRAFT).values), email: invite.email } : {}}
      done={open ? (invite.draft?.done ?? []) : []}
      contact={c.first || c.last || c.email || c.phone ? { name: `${c.first} ${c.last}`.trim(), email: c.email, phone: c.phone } : null}
    />
  );
}
