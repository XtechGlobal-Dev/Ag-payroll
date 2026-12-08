/**
 * Two-tone icons from the user's "Payroll businesses, redesign" file (2026-12-08): a line drawing (`l`) over a
 * 30% fill of the same colour (`f`), on a 24px grid. Decorative; they take the text colour.
 */
const ICONS = {
  note: { l: "M3 6h18a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1zM14.5 12a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM5.5 12h.01M18.5 12h.01", f: "M3 6h18a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1z" },
  tower: { l: "M4 21V4a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v17M14 10h5a1 1 0 0 1 1 1v10M2 21h20M7.5 7h.01M10.5 7h.01M7.5 11h.01M10.5 11h.01M7.5 15h.01M10.5 15h.01M17 14h.01M17 17.5h.01", f: "M5 3h8a1 1 0 0 1 1 1v17H4V4a1 1 0 0 1 1-1z" },
  sliders: { l: "M4 6h9M17 6h3M4 12h3M11 12h9M4 18h9M17 18h3M17 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM11 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM17 18a2 2 0 1 1-4 0 2 2 0 0 1 4 0z", f: "M17 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM11 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM17 18a2 2 0 1 1-4 0 2 2 0 0 1 4 0z" },
  useradd: { l: "M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2.5 20.5c0-3.4 3.1-6 7.5-6 1.2 0 2.4.2 3.4.6M18 14v6M15 17h6", f: "M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2.5 20.5c0-3.4 3.1-6 7.5-6 1.2 0 2.4.2 3.4.6V20.5z" },
  draft: { l: "M13 3H6a1.5 1.5 0 0 0-1.5 1.5v15A1.5 1.5 0 0 0 6 21h4M13 3l5 5M13 3v4a1 1 0 0 0 1 1h4v1.5M8 12h4M8 16h2M19 12.8a1.8 1.8 0 0 1 2.5 2.5L16 21l-3.5 1 1-3.5z", f: "M13 3H6a1.5 1.5 0 0 0-1.5 1.5v15A1.5 1.5 0 0 0 6 21h4l8-9V8z" },
  badge: { l: "M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76zM8.8 12.2l2.2 2.2 4.2-4.6", f: "M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76z" },
  users: { l: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75", f: "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2z" },
  card: { l: "M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM10.5 10.5a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM5.8 16c.4-1.5 1.4-2.2 2.7-2.2s2.3.7 2.7 2.2M14.5 10h3.5M14.5 14h3.5", f: "M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z" },
  pin: { l: "M12 21s-7-6-7-11.5a7 7 0 0 1 14 0C19 15 12 21 12 21zM14.5 9.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z", f: "M12 21s-7-6-7-11.5a7 7 0 0 1 14 0C19 15 12 21 12 21z" },
  copy: { l: "M9 8h10a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1zM5 16H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h11a1 1 0 0 1 1 1v1", f: "M9 8h10a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" },
  play: { l: "M6 4.5v15a1 1 0 0 0 1.5.85l12-7.5a1 1 0 0 0 0-1.7l-12-7.5A1 1 0 0 0 6 4.5z", f: "M6 4.5v15a1 1 0 0 0 1.5.85l12-7.5a1 1 0 0 0 0-1.7l-12-7.5A1 1 0 0 0 6 4.5z" },
  search: { l: "M17.5 10.5a7 7 0 1 1-14 0 7 7 0 0 1 14 0zM16 16l5 5", f: "M17.5 10.5a7 7 0 1 1-14 0 7 7 0 0 1 14 0z" },
  funnel: { l: "M3 4h18l-7 8.5V20l-4-2v-5.5z", f: "M3 4h18l-7 8.5h-4z" },
  grid: { l: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z", f: "M4 4h6v6H4zM14 14h6v6h-6z" },
  list: { l: "M8.5 6H21M8.5 12H21M8.5 18H21M3.5 6h.01M3.5 12h.01M3.5 18h.01" },
  next: { l: "M9 5l7 7-7 7" },
  plus: { l: "M12 5v14M5 12h14" },
  person: { l: "M12 11.5a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20.5c0-3.6 3.3-6 7.5-6s7.5 2.4 7.5 6", f: "M12 11.5a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20.5c0-3.6 3.3-6 7.5-6s7.5 2.4 7.5 6z" },
  case: { l: "M4 8h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1zM8.5 8V6a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v2M3 13h18M12 12v2", f: "M4 8h16a1 1 0 0 1 1 1v4H3V9a1 1 0 0 1 1-1z" },
  spray: { l: "M3 3h.01M7 5h.01M11 7h.01M3 7h.01M7 9h.01M3 11h.01M15 5h4v4h-4zM19 9l2 2v10a1 1 0 0 1-1 1h-6a1 1 0 0 1-1-1V11l2-2M13 14l8-2M13 19l8-2", f: "M15 9h4l2 2v10a1 1 0 0 1-1 1h-6a1 1 0 0 1-1-1V11z" },
  food: { l: "M3 2v7a2 2 0 0 0 2 2h4a2 2 0 0 0 2-2V2M7 2v20M21 15V2a5 5 0 0 0-5 5v6a2 2 0 0 0 2 2h3zM21 15v7", f: "M21 15V2a5 5 0 0 0-5 5v6a2 2 0 0 0 2 2zM3 5h8v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" },
  child: { l: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM9 11.5h.01M15 11.5h.01M9.5 15.5c.7.6 1.5.9 2.5.9s1.8-.3 2.5-.9M12 3c1.8 0 2.8 1 2.8 2.2S13.9 7.2 13 7.2", f: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z" },
  flask: { l: "M10 2v7.5L4.7 18.6A2.3 2.3 0 0 0 6.7 22h10.6a2.3 2.3 0 0 0 2-3.4L14 9.5V2M8.5 2h7M6.5 16h11", f: "M6.5 16h11l1.8 2.6a2.3 2.3 0 0 1-2 3.4H6.7a2.3 2.3 0 0 1-2-3.4z" },
  // from the design file's "Payroll overview (one business)" board (2026-12-08)
  cal: { l: "M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM4 10h16M8 3v4M16 3v4M8 14h.01M12 14h.01M16 14h.01M8 17h.01M12 17h.01", f: "M5 5h14a1 1 0 0 1 1 1v4H4V6a1 1 0 0 1 1-1z" },
  trend: { l: "M4 4v15a1 1 0 0 0 1 1h15M8 15l4-4.5 3 2.5 5-6M16.5 7H20v3.5", f: "M8 15l4-4.5 3 2.5 5-6V20H8z" },
  clip: { l: "M9 4H6a1 1 0 0 0-1 1v15a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V5a1 1 0 0 0-1-1h-3M9 3h6v3H9zM9 14l2 2 4-4", f: "M6 4h12a1 1 0 0 1 1 1v15a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z" },
  clock: { l: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM12 7v5l3.5 2", f: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z" },
  sun: { l: "M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4", f: "M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0z" },
  x: { l: "M6 6l12 12M18 6L6 18" },
} satisfies Record<string, { l: string; f?: string }>;

export type DuoName = keyof typeof ICONS;

/** `line`: the line drawing only, without the 30% fill (the side bar's plain one-colour icons). */
export function Duo({ name, size = 20, stroke = 1.9, line = false }: { name: DuoName; size?: number; stroke?: number; line?: boolean }) {
  const icon: { l: string; f?: string } = ICONS[name];
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {icon.f && !line && <path d={icon.f} fill="currentColor" fillOpacity={0.3} stroke="none" />}
      <path d={icon.l} />
    </svg>
  );
}
