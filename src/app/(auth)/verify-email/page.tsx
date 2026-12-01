import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getOtpFlow } from "@server/auth/session";
import { maskEmail } from "@server/auth/validation";
import { AuthCard } from "@/components/auth/AuthCard";
import { OtpForm } from "@/components/auth/forms";

export const metadata: Metadata = { title: "Verify email · TAXUP" };

export default async function VerifyEmailPage() {
  const flow = await getOtpFlow("verify_email");
  if (!flow) redirect("/login");

  return (
    <AuthCard
      title="Check your email"
      sub={
        <>
          We sent a 6-digit code to <b>{maskEmail(flow.email)}</b>. Enter it to verify your email.
        </>
      }
      foot={<Link href="/login">Back to sign in</Link>}
    >
      <OtpForm purpose="verify_email" />
    </AuthCard>
  );
}
