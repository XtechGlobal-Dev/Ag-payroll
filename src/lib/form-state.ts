/** What a server action sends back to its form (shared by server actions and client forms). */
export interface FormState {
  /** Shown above the form. */
  error?: string;
  /** Shown in green above the form. */
  notice?: string;
  /** Shown under each field, keyed by the input's name. */
  fieldErrors?: Record<string, string[]>;
  /** Typed values to put back in the inputs (never passwords). */
  values?: Record<string, string>;
  /**
   * Sign-in details to show once on screen, only while no email provider is connected (the invite email was
   * not really sent). Never stored; gone on the next submit or reload.
   */
  reveal?: { email: string; password: string };
  /**
   * An invited person's self-onboarding link, to show once on screen (only its hash is kept), so the firm can pass
   * it on itself; `email` and `name` are theirs, for the "Email it" button.
   */
  link?: { url: string; email: string; name: string };
  /**
   * What happened to the invite's email: "sent" (a mail server took it), "logged" (email isn't set up in `.env`,
   * so nothing went out) or "failed" (the mail server refused it).
   */
  mail?: "sent" | "logged" | "failed";
  /** A file the server made, for the browser to save, and what was left out of it. */
  file?: { name: string; text: string };
  left?: { id: string; name: string; needs: string[] }[];
  /** Bulk import: how many employees were put on file. */
  imported?: number;
  /** Bulk import: the first few of them, for the closing screen's row of initials (each opens their own page). */
  people?: { id: string; name: string }[];
  /** Bulk import, refused: what is wrong in each row, by field, in the order the rows were sent. */
  rowErrors?: Record<string, string>[];
}

export const EMPTY_FORM: FormState = {};
