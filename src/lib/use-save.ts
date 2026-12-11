"use client";

import { unstable_rethrow } from "next/navigation";
import { useActionState } from "react";
import { EMPTY_FORM, type FormState } from "./form-state";

export const NOT_SAVED = "That wasn't saved. Check your connection and try again: what you typed is still here.";

/**
 * A form's Save. A save that can't reach the server (no connection, or the server is restarting) comes back as an
 * error on the form, with what was typed put back. Left to throw, it takes the whole page down and everything typed
 * with it (2026-12-11). Redirects still go through.
 */
export function useSave(save: (prev: FormState, data: FormData) => Promise<FormState>) {
  return useActionState(async (prev: FormState, data: FormData): Promise<FormState> => {
    try {
      return await save(prev, data);
    } catch (err) {
      unstable_rethrow(err);
      console.error(err);
      const values: Record<string, string> = {};
      for (const [name, value] of data) if (typeof value === "string") values[name] = value;
      return { error: NOT_SAVED, values };
    }
  }, EMPTY_FORM);
}
