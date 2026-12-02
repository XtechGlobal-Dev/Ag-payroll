import "server-only";

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set. Add it to .env (see .env.example).`);
  return value;
}

const trimSlash = (v: string) => v.trim().replace(/\/+$/, "");

/** Server settings from the single root .env file. Getters, so `next build` works before .env is filled in; a missing value fails on first use. */
export const authEnv = {
  get databaseUrl(): string {
    return required("DATABASE_URL");
  },
  /** Signs the short-lived sign-in cookie and encrypts the Accountant Genie tokens kept for each session. */
  get secret(): string {
    const secret = required("AUTH_SECRET");
    if (secret.length < 32) throw new Error("AUTH_SECRET must be at least 32 characters.");
    return secret;
  },
  /** Payroll's own public address. The sign-in callback and sign-out return address are built on it. */
  get appUrl(): string {
    return trimSlash(process.env.APP_URL ?? "http://localhost:3001");
  },
  /** Cookies are HTTPS-only in production. */
  get secureCookies(): boolean {
    return process.env.NODE_ENV === "production";
  },
};

/**
 * Accountant Genie, the identity provider and the API Payroll reads businesses from.
 * Register Payroll there once with `npm run oauth:client -- payroll …` (in the Accountant Genie repo); it
 * prints the client secret for AG_CLIENT_SECRET.
 */
export const agEnv = {
  /** The issuer its tokens name: Accountant Genie's public address. */
  get issuer(): string {
    return trimSlash(process.env.AG_ISSUER || process.env.NEXT_PUBLIC_AG_URL || "http://localhost:3000");
  },
  get clientId(): string {
    return process.env.AG_CLIENT_ID?.trim() || "payroll";
  },
  get clientSecret(): string {
    return required("AG_CLIENT_SECRET");
  },
  /** Where `/api/v1` answers. Usually the issuer; a separate API host when Accountant Genie runs split. */
  get apiBaseUrl(): string {
    return trimSlash(process.env.AG_API_BASE_URL || this.issuer);
  },
  get redirectUri(): string {
    return `${authEnv.appUrl}/auth/callback`;
  },
  /** Where Accountant Genie sends the person after signing out (registered as the post-logout address). */
  get postLogoutUri(): string {
    return `${authEnv.appUrl}/`;
  },
};
