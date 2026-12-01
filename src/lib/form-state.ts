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
}

export const EMPTY_FORM: FormState = {};
