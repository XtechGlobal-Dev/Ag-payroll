import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { HOME_FOR } from "@server/auth/constants";
import { getSessionUser } from "@server/auth/dal";
import { AuthCard } from "@/components/auth/AuthCard";
import { SignupForm } from "@/components/auth/forms";

export const metadata: Metadata = { title: "Create account · TAXUP" };

export default async function SignupPage() {
  const user = await getSessionUser();
  if (user) redirect(HOME_FOR[user.role]);

  return (
    <AuthCard
      title="Create your CA account"
      sub="For accountants and tax agents. Companies are added by their accountant and get their sign in by email."
      foot={
        <>
          Already have an account? <Link href="/login">Sign in</Link>
        </>
      }
    >
      <SignupForm />
    </AuthCard>
  );
}
