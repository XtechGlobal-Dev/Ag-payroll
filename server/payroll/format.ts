/** Round to cents without floating point drift (0.005 rounds up). */
export const r2 = (x: number): number => Math.round(Number((x * 100).toPrecision(12))) / 100;

/** Australian dollars, e.g. $1,234.50 or −$12.00. */
export const money = (v: number, dp = 2): string =>
  (v < 0 ? "−$" : "$") +
  Math.abs(v).toLocaleString("en-AU", { minimumFractionDigits: dp, maximumFractionDigits: dp });

/** Hours with up to two decimals, e.g. 7.5. */
export const hours = (h: number): string =>
  (Math.round(h * 100) / 100).toLocaleString("en-AU", { maximumFractionDigits: 2 });

export const cap = (s: string): string => s[0].toUpperCase() + s.slice(1);

export const initials = (name: string): string =>
  String(name)
    .split(" ")
    .map((p) => p[0] || "")
    .join("")
    .slice(0, 2)
    .toUpperCase();
