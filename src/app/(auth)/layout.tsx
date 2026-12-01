/** Sign-in screens: no app shell, just the centred card. */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return <main className="auth-page">{children}</main>;
}
