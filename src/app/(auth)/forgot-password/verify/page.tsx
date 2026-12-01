import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getOtpFlow } from "@server/auth/session";
import { maskEmail } from "@server/auth/validation";
import { AuthCard } from "@/components/auth/AuthCard";
import { OtpForm } from "@/components/auth/forms";

export const metadata: Metadata = { title: "Enter code · TAXUP" };

export default async function ResetOtpPage() {
  const flow = await getOtpFlow("reset_password");
  if (!flow) redirect("/forgot-password");

  return (
    <AuthCard
      title="Enter the code"
      sub={
        <>
          If <b>{maskEmail(flow.email)}</b> has a TAXUP account, a 6-digit code is on its way. It expires in 10 minutes.
        </>
      }
      foot={<Link href="/forgot-password">Use a different email</Link>}
    >
      <OtpForm purpose="reset_password" />
    </AuthCard>
  );
}
