"use server";

import { refresh } from "next/cache";
import { getSession, requireUser } from "@server/auth/dal";
import { syncOrganisations, syncProblemText } from "@server/store/org-store";
import type { RefreshResult } from "@/components/dashboard/BusinessDirectory";

/** Refresh, at most this often: a second press straight after the first reads nothing new. */
const REFRESH_EVERY_SECONDS = 10;

/**
 * "Refresh" on the businesses page: reads the firm's businesses from Accountant Genie now, without waiting for the
 * few-minute refresh, and redraws the page. Anyone signed in may (it only reads, with their own access token).
 */
export async function refreshBusinessesAction(): Promise<RefreshResult> {
  await requireUser("/");
  const session = await getSession();
  if (!session) return { error: "You've been signed out. Sign in again." };
  try {
    await syncOrganisations(session, { maxAgeSeconds: REFRESH_EVERY_SECONDS });
  } catch (error) {
    console.error("[payroll] business refresh failed", error);
    return { error: syncProblemText(error) };
  }
  refresh();
  return { ok: true };
}
