import Link from "next/link";

/** Centred card used by every sign-in screen. */
export function AuthCard({ title, sub, children, foot }: { title: string; sub?: React.ReactNode; children: React.ReactNode; foot?: React.ReactNode }) {
  return (
    <div className="auth-card card">
      <Link href="/login" className="auth-brand" aria-label="TAXUP sign in">
        <i>T</i>TAXUP
      </Link>
      <h1>{title}</h1>
      {sub && <p className="auth-sub">{sub}</p>}
      {children}
      {foot && <div className="auth-foot">{foot}</div>}
    </div>
  );
}
