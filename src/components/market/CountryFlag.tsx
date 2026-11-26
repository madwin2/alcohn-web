import type { MarketCode } from '@/lib/markets/types';

/**
 * Banderas en SVG inline (los emojis de bandera no se renderizan en Windows).
 * Simplificadas para verse bien a 20–28px.
 */
export default function CountryFlag({
  code,
  className = 'h-4 w-6',
}: {
  code: MarketCode;
  className?: string;
}) {
  const common = {
    viewBox: '0 0 30 20',
    className: `${className} shrink-0`,
    'aria-hidden': true as const,
    preserveAspectRatio: 'xMidYMid slice',
  };

  switch (code) {
    case 'ar':
      return (
        <svg {...common}>
          <rect width="30" height="20" fill="#74ACDF" />
          <rect y="6.667" width="30" height="6.667" fill="#fff" />
          <circle cx="15" cy="10" r="2.1" fill="#F6B40E" stroke="#85340A" strokeWidth="0.35" />
        </svg>
      );
    case 'cl':
      return (
        <svg {...common}>
          <rect width="30" height="20" fill="#fff" />
          <rect y="10" width="30" height="10" fill="#D52B1E" />
          <rect width="10" height="10" fill="#0039A6" />
          <path
            d="M5 2.4l.9 2.7h2.8l-2.3 1.7.9 2.7L5 7.8 2.7 9.5l.9-2.7-2.3-1.7h2.8z"
            fill="#fff"
          />
        </svg>
      );
    case 'pe':
      return (
        <svg {...common}>
          <rect width="30" height="20" fill="#fff" />
          <rect width="10" height="20" fill="#D91023" />
          <rect x="20" width="10" height="20" fill="#D91023" />
        </svg>
      );
    case 'co':
      return (
        <svg {...common}>
          <rect width="30" height="20" fill="#FCD116" />
          <rect y="10" width="30" height="5" fill="#003893" />
          <rect y="15" width="30" height="5" fill="#CE1126" />
        </svg>
      );
    case 'mx':
      return (
        <svg {...common}>
          <rect width="30" height="20" fill="#fff" />
          <rect width="10" height="20" fill="#006847" />
          <rect x="20" width="10" height="20" fill="#CE1126" />
          <circle cx="15" cy="10" r="2.2" fill="#8C5A2B" />
        </svg>
      );
  }
}
