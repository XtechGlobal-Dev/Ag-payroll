import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { HOME_FOR } from "@server/auth/constants";
import { getSessionUser } from "@server/auth/dal";
import { AuthCard } from "@/components/auth/AuthCard";
import { LoginForm } from "@/components/auth/forms";

export const metadata: Metadata = { title: "Sign in · TAXUP" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ reset?: string }> }) {
  const user = await getSessionUser();
  if (user) redirect(user.mustChangePassword ? "/change-password" : HOME_FOR[user.role]);
  const { reset } = await searchParams;

  return (
    <AuthCard
      title="Sign in"
      sub="Accountants and companies use the same sign in."
      foot={
        <>
          Accountant (CA) without an account? <Link href="/signup">Create one</Link>
        </>
      }
    >
      <LoginForm notice={reset ? "Password saved. Sign in with your new password." : undefined} />
    </AuthCard>
  );
}
