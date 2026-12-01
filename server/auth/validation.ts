/** Form field checks shared by the auth actions. Pure functions. */

export function cleanEmail(value: FormDataEntryValue | null): string {
  return String(value ?? "").trim().toLowerCase();
}

export function cleanText(value: FormDataEntryValue | null, max = 120): string {
  return String(value ?? "").trim().replace(/\s+/g, " ").slice(0, max);
}

export function isEmail(email: string): boolean {
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

export function cleanOtp(value: FormDataEntryValue | null): string {
  return String(value ?? "").replace(/\D/g, "");
}

/** ABN: 11 digits that pass the ATO weighted checksum. Returns the digits, or null. */
export function normaliseAbn(value: string): string | null {
  const digits = value.replace(/\s/g, "");
  if (!/^\d{11}$/.test(digits)) return null;
  const weights = [10, 1, 3, 5, 7, 9, 11, 13, 15, 17, 19];
  const sum = digits.split("").reduce((acc, d, i) => acc + (Number(d) - (i === 0 ? 1 : 0)) * weights[i], 0);
  return sum % 89 === 0 ? digits : null;
}

export function formatAbn(abn: string | null): string {
  return abn ? `${abn.slice(0, 2)} ${abn.slice(2, 5)} ${abn.slice(5, 8)} ${abn.slice(8)}` : "";
}

/** "ankush@firm.com.au" → "an••••@firm.com.au" for "we sent a code to …". */
export function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!domain) return email;
  return `${local.slice(0, Math.min(2, local.length))}${"•".repeat(Math.max(2, local.length - 2))}@${domain}`;
}
