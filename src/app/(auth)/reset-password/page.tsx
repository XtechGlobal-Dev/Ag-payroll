import type { Metadata } from "next";
import Link from "next/link";
import { peekPasswordReset } from "@server/auth/session";
import { AuthCard } from "@/components/auth/AuthCard";
import { ResetPasswordForm } from "@/components/auth/forms";

export const metadata: Metadata = { title: "Reset password · TAXUP" };

export default async function ResetPasswordPage() {
  const userId = await peekPasswordReset();

  if (!userId)
    return (
      <AuthCard title="Reset expired" sub="This password reset has expired or was already used." foot={<Link href="/login">Back to sign in</Link>}>
        <Link href="/forgot-password" className="btn btn-primary btn-block">
          Start again
        </Link>
      </AuthCard>
    );

  return (
    <AuthCard title="Choose a new password" sub="You'll be signed out on every other device.">
      <ResetPasswordForm />
    </AuthCard>
  );
}
