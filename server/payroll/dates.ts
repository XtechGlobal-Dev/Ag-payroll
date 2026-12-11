import type { Settings } from "./types";

export function addDays(iso: string, n: number): Date | null {
  const d = new Date(iso + "T00:00:00");
  if (isNaN(d.getTime())) return null;
  d.setDate(d.getDate() + n);
  return d;
}

export function periodEnd(s: Pick<Settings, "freq" | "start">): Date | null {
  if (s.freq === "weekly") return addDays(s.start, 6);
  if (s.freq === "fortnightly") return addDays(s.start, 13);
  const d = new Date(s.start + "T00:00:00");
  if (isNaN(d.getTime())) return null;
  return new Date(d.getFullYear(), d.getMonth() + 1, d.getDate() - 1);
}

/** 16 Nov 2026, or Mon, 16 Nov 2026 when long. */
export const formatDate = (d: Date | null, long = false): string =>
  d
    ? d.toLocaleDateString(
        "en-AU",
        long ? { weekday: "short", day: "numeric", month: "short", year: "numeric" } : { day: "numeric", month: "short", year: "numeric" },
      )
    : "–";

/** 16 Nov – 29 Nov 2026 */
export function shortRange(s: Settings): string {
  const start = addDays(s.start, 0);
  const end = periodEnd(s);
  if (!start || !end) return "–";
  const mo = (d: Date) => d.toLocaleDateString("en-AU", { month: "short" });
  return `${start.getDate()} ${mo(start)} – ${end.getDate()} ${mo(end)} ${end.getFullYear()}`;
}
