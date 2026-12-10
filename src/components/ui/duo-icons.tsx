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
  // the self-onboarding invite and the Onboarding tab's "add employees" cards (2026-12-09)
  ext: { l: "M14 4h6v6M20 4l-9 9M18 13.5V19a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5.5" },
  wallet: { l: "M4 6.5A1.5 1.5 0 0 1 5.5 5H18v3M4 6.5V18a2 2 0 0 0 2 2h13a1 1 0 0 0 1-1V9a1 1 0 0 0-1-1H5.5A1.5 1.5 0 0 1 4 6.5zM16.5 14h.01", f: "M4 8h15a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H6a2 2 0 0 1-2-2z" },
  bank: { l: "M3 9.5 12 4l9 5.5M4.5 9.5h15M6 10v7M10 10v7M14 10v7M18 10v7M5 17h14M4 20h16", f: "M3 9.5 12 4l9 5.5z" },
  sheet: { l: "M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM4 9.5h16M4 14.5h16M10 9.5V20", f: "M5 4h14a1 1 0 0 1 1 1v4.5H4V5a1 1 0 0 1 1-1z" },
  // the Employees page (2026-12-09)
  alert: { l: "M21.7 18l-8-14a2 2 0 0 0-3.4 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.7-3zM12 9v4M12 17h.01", f: "M21.7 18l-8-14a2 2 0 0 0-3.4 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.7-3z" },
  dots: { l: "M12 5h.01M12 12h.01M12 19h.01" },
  pencil: { l: "M21.2 6.8a2.8 2.8 0 0 0-4-4L3.8 16.2a2 2 0 0 0-.5.8L2 21.4a.5.5 0 0 0 .6.6l4.4-1.3a2 2 0 0 0 .8-.5zM15 5l4 4", f: "M17.2 2.8a2.8 2.8 0 0 1 4 4L7.8 20.2a2 2 0 0 1-.8.5L2.6 22a.5.5 0 0 1-.6-.6L3.3 17a2 2 0 0 1 .5-.8z" },
  userout: { l: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 11h-6", f: "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2z" },
  userin: { l: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM16 11l2 2 4-4", f: "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2z" },
  // self-onboarding (2026-12-09)
  check: { l: "M5 12.5l4.5 4.5L19 7.5" },
  // bulk import (2026-12-09)
  download: { l: "M12 4v11M7.5 10.5 12 15l4.5-4.5M5 15v3.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V15" },
  upload: { l: "M12 15V4M7.5 8.5 12 4l4.5 4.5M5 15v3.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V15" },
  trash: { l: "M4 7h16M9.5 7V5a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v2M6.5 7l.8 12a1.5 1.5 0 0 0 1.5 1.4h6.4a1.5 1.5 0 0 0 1.5-1.4L17.5 7M10 11v5.5M14 11v5.5" },
  arrowr: { l: "M5 12h14M13 6l6 6-6 6" },
  info: { l: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM12 11v5M12 7.8h.01", f: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z" },
  dollar: { l: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM15 8.5h-4a1.8 1.8 0 0 0 0 3.5h2a1.8 1.8 0 0 1 0 3.5H9M12 6.5v2M12 15.5v2", f: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z" },
} satisfies Record<string, { l: string; f?: string }>;

export type DuoName = keyof typeof ICONS;

/**
 * Every icon is drawn light: the line drawing only, no fill (user request 2026-12-09: "gray and light icons with
 * thin strokes"). Its colour (gray) and its thin stroke come from the "Icons" block at the end of globals.css, which
 * overrides `stroke`; `line` and the `f` fills are kept so a two-tone look can come back from this one place.
 */
export function Duo({ name, size = 20, stroke = 1.9 }: { name: DuoName; size?: number; stroke?: number; line?: boolean }) {
  const icon: { l: string; f?: string } = ICONS[name];
  return (
    <svg className={`ico ico-${name}`} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={icon.l} />
    </svg>
  );
}
