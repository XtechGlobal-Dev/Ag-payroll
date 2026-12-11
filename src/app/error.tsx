"use client";

import { useEffect } from "react";

/**
 * A page that couldn't be shown: the server or the database didn't answer, or something broke (2026-12-11). Next's
 * own page for it follows the computer's dark mode and says nothing useful. A Save that fails doesn't come here: it
 * stays on its form (src/lib/use-save.ts). Looks like the not-found page; my own design, not reviewed yet.
 */
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div className="nf">
      <main className="nf-card">
        {/* eslint-disable-next-line @next/next/no-img-element -- static brand file, already the right size */}
        <img className="nf-logo" src="/images/logo-full.png" alt="Accountant Genie Payroll" width={84} height={32} />
        <h1 style={{ marginTop: 22 }}>This page didn&apos;t load</h1>
        <p role="alert">Payroll couldn&apos;t reach its server, or something went wrong there. Check your connection and try again.</p>
        <div className="nf-actions">
          <button type="button" className="bbtn primary" onClick={() => retry()}>
            Try again
          </button>
          {/* a plain link: it loads Payroll afresh */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a className="bbtn" href="/">
            Open Payroll
          </a>
        </div>
      </main>
    </div>
  );
}
