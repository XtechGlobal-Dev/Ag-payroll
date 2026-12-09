import type { Metadata } from "next";
import { inviteForLink } from "@server/onboard/link";
import { todayIso } from "@server/payroll";
import { OnboardDone, OnboardGone, SelfOnboardPage } from "@/components/onboard/SelfOnboardPage";

// never listed by a search engine, and the address (which holds the secret) is never passed on to a site it links to
export const metadata: Metadata = { title: "Your payroll details", robots: { index: false, follow: false }, referrer: "no-referrer" };
export const dynamic = "force-dynamic";

/**
 * An invited person's own page (self-onboarding, user request 2026-12-09). There is no sign-in: the link's secret
 * lets them in. A link that opens nothing (wrong, replaced, or its invite already reviewed or deleted) gets one
 * plain answer; one whose details have been sent only says thanks, so it never shows them to anyone again.
 */
export default async function OnboardRoute({ params }: { params: Promise<{ clientId: string; inviteId: string; secret: string }> }) {
  const { clientId, inviteId, secret } = await params;
  const found = await inviteForLink(clientId, inviteId, secret);
  if (!found) return <OnboardGone />;
  const { invite } = found;
  const business = invite.business || "your employer";
  if (invite.answers) return <OnboardDone first={invite.first} business={business} />;
  const c = invite.contact;
  return (
    <SelfOnboardPage
      org={clientId}
      invite={inviteId}
      secret={secret}
      business={business}
      today={todayIso()}
      due={invite.due}
      start={{ first: invite.first, last: invite.last, email: invite.email }}
      contact={c.first || c.last || c.email || c.phone ? { name: `${c.first} ${c.last}`.trim(), email: c.email, phone: c.phone } : null}
    />
  );
}
