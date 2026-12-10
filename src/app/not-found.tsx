import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Page not found" };

const AG_URL = (process.env.NEXT_PUBLIC_AG_URL ?? "").replace(/\/$/, "");

/**
 * The page for an address that opens nothing: one that matches no page, a business that isn't the person's (or
 * doesn't exist: the two must look the same), an employee or invite that is no longer on file, and `/admin` for
 * anyone who isn't staff. It replaces Next's own 404, which follows the computer's dark mode and came out as dark
 * text on black, since Payroll is light only.
 *
 * It stands alone, with no side bar: it is sent with every page, so it stays a Server Component with plain links,
 * and it must not say anything about what the address might have been.
 */
export default function NotFound() {
  return (
    <div className="nf">
      <main className="nf-card">
        <Link className="nf-logo" href="/" prefetch={false}>
          {/* eslint-disable-next-line @next/next/no-img-element -- static brand file, already the right size */}
          <img src="/images/logo-full.png" alt="Accountant Genie Payroll" width={84} height={32} />
        </Link>
        <div className="nf-art" aria-hidden="true">
          <div className="nf-win">
            <span>
              <i />
              <i />
              <i />
              <em />
            </span>
            <b className="num">404</b>
            <u />
            <u />
          </div>
          <strong>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="11" cy="11" r="6.5" />
              <path d="M16 16l4 4" />
            </svg>
          </strong>
        </div>
        <h1>This page can&apos;t be found</h1>
        <p>The address may be mistyped, or the page may have been moved or removed. Check the address, or start again from Payroll.</p>
        <div className="nf-actions">
          <Link className="bbtn primary" href="/" prefetch={false}>
            Open Payroll
          </Link>
          {AG_URL && (
            <a className="bbtn" href={AG_URL}>
              Accountant Genie
            </a>
          )}
        </div>
      </main>
    </div>
  );
}
