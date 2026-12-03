"use client";

import { useEffect } from "react";

/**
 * Keeps every open Payroll tab's sign-in status current, in real time (3 December 2026).
 *
 * If this browser is no longer signed in — signed out here or in Accountant Genie, or the Accountant Genie
 * session ended (password changed, deactivated, suspended, idle) — the tab goes through /auth/login, which
 * shows Accountant Genie's sign-in and brings the person back to the same page. If someone else is signed
 * in now, the tab reloads.
 *
 * Payroll tabs tell each other over a BroadcastChannel; every tab also asks /auth/status every 15 seconds
 * while visible and whenever it comes back into view. A message only prompts a check (shortly after, so a
 * sign-out has time to reach Accountant Genie first); the server's answer decides.
 */

const CHANNEL = "agp-session";
const EVERY_MS = 15_000;
const AFTER_MESSAGE_MS = 1_500;

/** Tell the other Payroll tabs to check now (used by Sign out). */
export function announceSessionChange(): void {
  if (typeof BroadcastChannel === "undefined") return;
  const channel = new BroadcastChannel(CHANNEL);
  channel.postMessage({ type: "changed" });
  channel.close();
}

export function SessionWatch({ userId }: { userId: string }) {
  useEffect(() => {
    let stopped = false;
    let busy = false;
    const channel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(CHANNEL);
    const timeouts: number[] = [];

    async function check() {
      if (stopped || busy || document.visibilityState !== "visible") return;
      busy = true;
      try {
        const res = await fetch("/auth/status", { cache: "no-store" });
        if (!res.ok || stopped) return;
        const status = (await res.json()) as { signedIn: boolean; userId: string | null };
        if (!status.signedIn) {
          const here = window.location.pathname + window.location.search;
          window.location.assign(`/auth/login?returnTo=${encodeURIComponent(here)}`);
        } else if (status.userId !== userId) {
          window.location.reload();
        }
      } catch {
        // Offline or the server restarting: ask again next time.
      } finally {
        busy = false;
      }
    }

    channel?.postMessage({ type: "changed" });
    if (channel) channel.onmessage = () => void timeouts.push(window.setTimeout(() => void check(), AFTER_MESSAGE_MS));
    const onShow = () => {
      if (document.visibilityState === "visible") void check();
    };
    document.addEventListener("visibilitychange", onShow);
    window.addEventListener("focus", onShow);
    const timer = window.setInterval(() => void check(), EVERY_MS);
    // A page opened from Accountant Genie (Apps → Payroll) may belong to an earlier session: check at once.
    void check();
    return () => {
      stopped = true;
      channel?.close();
      timeouts.forEach((t) => window.clearTimeout(t));
      document.removeEventListener("visibilitychange", onShow);
      window.removeEventListener("focus", onShow);
      window.clearInterval(timer);
    };
  }, [userId]);

  return null;
}
