import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard } from "@/components/auth/AuthCard";
import { ForgotPasswordForm } from "@/components/auth/forms";

export const metadata: Metadata = { title: "Forgot password · TAXUP" };

export default function ForgotPasswordPage() {
  return (
    <AuthCard
      title="Forgot password"
      sub="Enter the email you sign in with. If it has an account, we'll send a 6-digit code to reset your password."
      foot={<Link href="/login">Back to sign in</Link>}
    >
      <ForgotPasswordForm />
    </AuthCard>
  );
}
