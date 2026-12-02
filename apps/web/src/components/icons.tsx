/* Uygulama genelinde kullanılan satır içi SVG simgeler (harici bağımlılık yok). */

type IconProps = { className?: string };

const base = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
};

export const UsersIcon = ({ className }: IconProps) => (
  <svg {...base} className={className}>
    <circle cx="9" cy="8" r="3.5" />
    <path d="M2.5 20c.6-3.6 3.3-5.5 6.5-5.5s5.9 1.9 6.5 5.5" />
    <path d="M15.5 4.8a3.5 3.5 0 0 1 0 6.4M18 14.8c2 .7 3.2 2.5 3.5 5.2" />
  </svg>
);

export const CashIcon = ({ className }: IconProps) => (
  <svg {...base} className={className}>
    <rect x="2.5" y="6" width="19" height="12" rx="2.5" />
    <circle cx="12" cy="12" r="2.8" />
    <path d="M6 9.5v5M18 9.5v5" />
  </svg>
);

export const BankIcon = ({ className }: IconProps) => (
  <svg {...base} className={className}>
    <path d="M3 9.5 12 4l9 5.5" />
    <path d="M5 10v7.5M9.5 10v7.5M14.5 10v7.5M19 10v7.5" />
    <path d="M3 20.5h18" />
  </svg>
);

export const ChequeIcon = ({ className }: IconProps) => (
  <svg {...base} className={className}>
    <rect x="2.5" y="5.5" width="19" height="13" rx="2.5" />
    <path d="M6 10h6M6 14h3.5" />
    <path d="m13.5 15 1.6-1.6 1.4 1 2-2.4" />
  </svg>
);

export const InvoiceIcon = ({ className }: IconProps) => (
  <svg {...base} className={className}>
    <path d="M6 2.8h9l4 4V21l-2.3-1.4L14.3 21 12 19.6 9.7 21l-2.4-1.4L5 21V3.8a1 1 0 0 1 1-1Z" />
    <path d="M14.5 3v4h4M8.5 10.5h7M8.5 14h7" />
  </svg>
);

export const ChartIcon = ({ className }: IconProps) => (
  <svg {...base} className={className}>
    <path d="M3.5 20.5h17" />
    <rect x="5" y="12" width="3" height="6" rx=".8" />
    <rect x="10.5" y="8" width="3" height="10" rx=".8" />
    <rect x="16" y="4" width="3" height="14" rx=".8" />
  </svg>
);

export const ArrowRightIcon = ({ className }: IconProps) => (
  <svg {...base} strokeWidth={2} className={className}>
    <path d="M5 12h14m-5-5 5 5-5 5" />
  </svg>
);

export const ArrowDownLeftIcon = ({ className }: IconProps) => (
  <svg {...base} strokeWidth={2} className={className}>
    <path d="M17 7 7 17M7 9v8h8" />
  </svg>
);

export const ArrowUpRightIcon = ({ className }: IconProps) => (
  <svg {...base} strokeWidth={2} className={className}>
    <path d="M7 17 17 7M9 7h8v8" />
  </svg>
);

export const LogoutIcon = ({ className }: IconProps) => (
  <svg {...base} className={className}>
    <path d="M14 4.5h3.5a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H14" />
    <path d="M10 8l-4 4 4 4M6 12h9.5" />
  </svg>
);

export const SettingsIcon = ({ className }: IconProps) => (
  <svg {...base} className={className}>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" />
  </svg>
);
