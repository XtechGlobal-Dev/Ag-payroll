import "server-only";

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set. Add it to .env (see .env.example).`);
  return value;
}

/** Server settings from the single root .env file. Getters, so `next build` works before .env is filled in; a missing value fails on first use. */
export const authEnv = {
  get databaseUrl(): string {
    return required("DATABASE_URL");
  },
  get secret(): string {
    const secret = required("AUTH_SECRET");
    if (secret.length < 32) throw new Error("AUTH_SECRET must be at least 32 characters.");
    return secret;
  },
  get appUrl(): string {
    return (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  },
  /** Cookies are HTTPS-only in production. */
  get secureCookies(): boolean {
    return process.env.NODE_ENV === "production";
  },
};
