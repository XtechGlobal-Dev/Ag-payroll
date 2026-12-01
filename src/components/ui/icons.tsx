/** Icons copied from the artifact (inline SVG, decorative). */

export const CalendarIcon = ({ style }: { style?: React.CSSProperties }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true" style={style}>
    <rect x="3" y="5" width="18" height="16" rx="3" />
    <path d="M3 10h18M8 3v4M16 3v4M7.5 14h2M11.5 14h2M15.5 14h1M7.5 17.5h2M11.5 17.5h2" />
  </svg>
);

export const UsersIcon = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <circle cx="9" cy="8" r="3.5" />
    <path d="M2.5 19c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6v1h-13z" />
    <circle cx="17" cy="9" r="2.8" />
    <path d="M15.8 13.2c3.4-.6 5.9 1.6 5.9 4.8v1h-4.6c0-2.3-.5-4.2-1.3-5.8z" />
  </svg>
);

export const ReportingIcon = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <rect x="4" y="11" width="4" height="9" rx="1.2" />
    <rect x="10" y="5" width="4" height="15" rx="1.2" />
    <rect x="16" y="9" width="4" height="11" rx="1.2" />
  </svg>
);

export const SettingsIcon = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zm9 4.6v-2.2l-2.3-.5a7 7 0 0 0-.7-1.7l1.3-2-1.6-1.6-2 1.3a7 7 0 0 0-1.7-.7L13.5 3h-2.2l-.5 2.3a7 7 0 0 0-1.7.7l-2-1.3-1.6 1.6 1.3 2a7 7 0 0 0-.7 1.7L3 10.5v2.2l2.3.5c.2.6.4 1.2.7 1.7l-1.3 2 1.6 1.6 2-1.3c.5.3 1.1.6 1.7.7l.5 2.3h2.2l.5-2.3c.6-.2 1.2-.4 1.7-.7l2 1.3 1.6-1.6-1.3-2c.3-.5.6-1.1.7-1.7z" />
  </svg>
);

export const BellIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15z" />
    <path d="M10 20.5a2.2 2.2 0 0 0 4 0" />
  </svg>
);

export const DollarIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="12" r="11" fill="currentColor" />
    <path d="M15.5 8.6c-.6-1-1.9-1.6-3.4-1.6-2 0-3.4 1-3.4 2.5 0 3.5 7 1.8 7 5 0 1.6-1.6 2.6-3.6 2.6-1.6 0-3-.7-3.6-1.8M12 5v14" stroke="#fff" strokeWidth="1.9" fill="none" strokeLinecap="round" />
  </svg>
);

export const ShieldIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 2l8 3v6.5c0 5-3.4 8.9-8 10.5-4.6-1.6-8-5.5-8-10.5V5z" fill="currentColor" />
    <path d="M12 7.2l1.5 3 3.3.4-2.4 2.3.6 3.3-3-1.6-3 1.6.6-3.3-2.4-2.3 3.3-.4z" fill="#fff" />
  </svg>
);

export const CalculatorIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <rect x="4" y="2.5" width="16" height="19" rx="3" fill="currentColor" />
    <rect x="7" y="5.5" width="10" height="4" rx="1" fill="#fff" />
    <g fill="#fff">
      <circle cx="8.5" cy="13" r="1.1" />
      <circle cx="12" cy="13" r="1.1" />
      <circle cx="15.5" cy="13" r="1.1" />
      <circle cx="8.5" cy="17" r="1.1" />
      <circle cx="12" cy="17" r="1.1" />
      <circle cx="15.5" cy="17" r="1.1" />
    </g>
  </svg>
);

export const WarnIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 2.5l10.5 18.5h-21z" fill="currentColor" stroke="currentColor" strokeLinejoin="round" strokeWidth="1.5" />
    <path d="M12 9v5.2" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
    <circle cx="12" cy="17.6" r="1.4" fill="#fff" />
  </svg>
);

export const OkCircleIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="12" r="11" fill="currentColor" />
    <path d="M7 12.5l3.2 3.2L17 9" stroke="#fff" strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const CheckIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
);

/* ---------- TAXUP dashboard theme (line icons, 1.8 stroke) ---------- */
const line = { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;

export const GridIcon = () => (
  <svg {...line}>
    <rect x="3.5" y="3.5" width="7" height="7" rx="1.6" />
    <rect x="13.5" y="3.5" width="7" height="7" rx="1.6" />
    <rect x="3.5" y="13.5" width="7" height="7" rx="1.6" />
    <rect x="13.5" y="13.5" width="7" height="7" rx="1.6" />
  </svg>
);

export const WalletIcon = () => (
  <svg {...line}>
    <rect x="3" y="6" width="18" height="14" rx="2.5" />
    <path d="M3 10h18M16 15h2M7 6l8-3 1.5 3" />
  </svg>
);

export const PeopleIcon = () => (
  <svg {...line}>
    <circle cx="9" cy="8" r="3.2" />
    <path d="M3 19.5c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5" />
    <path d="M16 5.2a3 3 0 0 1 0 5.6M18.5 14.4c1.6.7 2.5 2.4 2.5 4.6" />
  </svg>
);

export const BuildingIcon = () => (
  <svg {...line}>
    <path d="M4 20.5V5a1.5 1.5 0 0 1 1.5-1.5h8A1.5 1.5 0 0 1 15 5v15.5M15 9.5h3.5A1.5 1.5 0 0 1 20 11v9.5M2.5 20.5h19" />
    <path d="M7.5 7.5h4M7.5 11h4M7.5 14.5h4" />
  </svg>
);

export const ChartIcon = () => (
  <svg {...line}>
    <path d="M4 19.5h16M7 16v-5M11 16V7M15 16v-3M19 16V9" />
  </svg>
);

export const FileIcon = () => (
  <svg {...line}>
    <path d="M14 3.5H7A1.5 1.5 0 0 0 5.5 5v14A1.5 1.5 0 0 0 7 20.5h10a1.5 1.5 0 0 0 1.5-1.5V8z" />
    <path d="M14 3.5V8h4.5M9 12.5h6M9 16h6" />
  </svg>
);

export const GearIcon = () => (
  <svg {...line}>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
  </svg>
);

export const ArrowUpRightIcon = () => (
  <svg {...line}>
    <path d="M7 17 17 7M8 7h9v9" />
  </svg>
);

export const ChevronDownIcon = () => (
  <svg {...line}>
    <path d="m6 9 6 6 6-6" />
  </svg>
);

export const SparkIcon = () => (
  <svg {...line}>
    <path d="M12 3v4M12 17v4M3 12h4M17 12h4M6.3 6.3l2.5 2.5M15.2 15.2l2.5 2.5M6.3 17.7l2.5-2.5M15.2 8.8l2.5-2.5" />
  </svg>
);

export const ClockIcon = () => (
  <svg {...line}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 7.5V12l3 2" />
  </svg>
);

export const LockIcon = () => (
  <svg {...line}>
    <rect x="5" y="10.5" width="14" height="10" rx="2" />
    <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
  </svg>
);
