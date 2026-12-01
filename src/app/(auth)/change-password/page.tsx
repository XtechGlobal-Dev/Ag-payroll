import type { Metadata } from "next";
import Link from "next/link";
import { HOME_FOR } from "@server/auth/constants";
import { requireUser } from "@server/auth/dal";
import { AuthCard } from "@/components/auth/AuthCard";
import { ChangePasswordForm } from "@/components/auth/forms";
import { LogoutButton } from "@/components/shell/UserMenu";

export const metadata: Metadata = { title: "Change password · TAXUP" };

export default async function ChangePasswordPage() {
  const user = await requireUser(undefined, { allowTempPassword: true });
  const temporary = user.mustChangePassword;

  return (
    <AuthCard
      title={temporary ? "Choose your password" : "Change password"}
      sub={
        temporary ? (
          <>
            Welcome{user.companyName ? <>, <b>{user.companyName}</b></> : null}. You signed in with a temporary password. Choose your own to continue.
          </>
        ) : (
          "You'll be signed out on every other device."
        )
      }
      foot={temporary ? <LogoutButton className="btn-link" /> : <Link href={HOME_FOR[user.role]}>Cancel</Link>}
    >
      <ChangePasswordForm temporary={temporary} />
    </AuthCard>
  );
}
