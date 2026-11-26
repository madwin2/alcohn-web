'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { INTERNATIONAL_MARKETS, MARKETS } from '@/lib/markets/config';
import { marketPrefCookieOptions } from '@/lib/markets/geo';
import { marketPath, stripMarketFromPathname } from '@/lib/markets/paths';
import { useMarket } from '@/contexts/MarketContext';
import type { MarketCode } from '@/lib/markets/types';
import { usePathname } from 'next/navigation';
import CountryFlag from './CountryFlag';

const MARKET_OPTIONS: MarketCode[] = ['ar', ...INTERNATIONAL_MARKETS];

interface MarketSwitcherProps {
  className?: string;
  /** `compact`: botón cuadrado solo con bandera (header desktop). `full`: bandera + nombre (menú mobile). */
  variant?: 'compact' | 'full';
}

export default function MarketSwitcher({ className = '', variant = 'full' }: MarketSwitcherProps) {
  const pathname = usePathname() ?? '/';
  const currentPath = stripMarketFromPathname(pathname);
  const { market } = useMarket();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const selectMarket = (nextMarket: MarketCode) => {
    setOpen(false);
    if (nextMarket === market) return;
    const pref = marketPrefCookieOptions(nextMarket);
    document.cookie = `${pref.name}=${pref.value}; max-age=${pref.maxAge}; path=${pref.path}; samesite=${pref.sameSite}`;
    window.location.href = marketPath(nextMarket, currentPath);
  };

  const isCompact = variant === 'compact';

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`País: ${MARKETS[market].countryName}. Cambiar país`}
        className={
          isCompact
            ? 'inline-flex h-11 w-11 items-center justify-center border border-neutral-700 bg-neutral-900 transition-colors hover:border-white focus:outline-none focus:ring-2 focus:ring-white focus:ring-offset-2 focus:ring-offset-neutral-900'
            : 'flex h-11 w-full items-center gap-3 border border-neutral-700 bg-neutral-900 px-3 text-sm text-white transition-colors hover:border-white'
        }
      >
        <CountryFlag code={market} className={isCompact ? 'h-[15px] w-[22px]' : 'h-4 w-6'} />
        {!isCompact && (
          <>
            <span className="flex-1 text-left">{MARKETS[market].countryName}</span>
            <svg className="h-3.5 w-3.5 text-neutral-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="m6 9 6 6 6-6" />
            </svg>
          </>
        )}
      </button>

      {open && (
        <ul
          role="listbox"
          aria-label="Elegí tu país"
          className={`absolute z-[60] mt-2 min-w-[11rem] border border-neutral-700 bg-[rgba(17,16,14,0.98)] py-1 shadow-[0_20px_50px_rgba(0,0,0,0.45)] ${
            isCompact ? 'right-0' : 'left-0 right-0'
          }`}
        >
          {MARKET_OPTIONS.map((code) => {
            const selected = code === market;
            return (
              <li key={code} role="option" aria-selected={selected}>
                <button
                  type="button"
                  onClick={() => selectMarket(code)}
                  className={`flex w-full items-center gap-3 px-3 py-2.5 text-left text-sm transition-colors ${
                    selected ? 'bg-white/10 text-white' : 'text-neutral-300 hover:bg-white/5 hover:text-white'
                  }`}
                >
                  <CountryFlag code={code} className="h-4 w-6" />
                  {MARKETS[code].countryName}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <noscript>
        <div className="mt-2 flex flex-wrap gap-2">
          {MARKET_OPTIONS.map((code) => (
            <Link key={code} href={marketPath(code, currentPath)}>
              {MARKETS[code].countryName}
            </Link>
          ))}
        </div>
      </noscript>
    </div>
  );
}
