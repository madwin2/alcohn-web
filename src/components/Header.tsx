'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useMarket } from '@/contexts/MarketContext';
import { marketBuyPath, marketPath, stripMarketFromPathname } from '@/lib/markets/paths';
import ActionButton from './ActionButton';
import CartButton from './cart/CartButton';
import MarketSwitcher from './market/MarketSwitcher';
import ScrollProgressBar from './ScrollProgressBar';
import HeaderLogo from './HeaderLogo';

const navItems = [
  { href: '/productos', label: 'Productos' },
  { href: '/proceso', label: 'Proceso' },
  { href: '/como-usar-sellos', label: 'Uso de sellos' },
  { href: '/casos-reales', label: 'Casos reales' },
  { href: '/faq', label: 'FAQ' },
];

export default function Header() {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const pathname = usePathname() ?? '/';
  const { market } = useMarket();
  const currentPath = stripMarketFromPathname(pathname);
  const homeHref = marketPath(market, '/');
  const designHref = marketBuyPath(market);

  const closeMenu = () => setIsMenuOpen(false);

  useEffect(() => {
    closeMenu();
  }, [pathname]);

  useEffect(() => {
    if (!isMenuOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeMenu();
    };
    document.addEventListener('keydown', handleKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', handleKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [isMenuOpen]);

  /*
   * Celular: la barra se esconde al bajar y vuelve apenas se sube (deja más pantalla para el
   * contenido y el menú y el carrito siguen a un gesto). Siempre visible arriba de todo, con el
   * menú abierto, con el foco adentro y mientras se ve una sección marcada con
   * `data-keep-header` (la historia del proceso: su escenario fijo cuelga justo debajo de la barra).
   * Desktop: fija, como siempre.
   */
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    if (isMenuOpen) {
      setHidden(false);
      return;
    }
    const mobile = window.matchMedia('(max-width: 1023px)');
    const keep = new Set<Element>();
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.isIntersecting) keep.add(e.target);
        else keep.delete(e.target);
      }
      if (keep.size) setHidden(false);
    });
    document.querySelectorAll('[data-keep-header]').forEach((el) => io.observe(el));

    let lastY = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      if (!mobile.matches || keep.size || y < 120) {
        setHidden(false);
        lastY = y;
        return;
      }
      const dy = y - lastY;
      // Un margen chico para que un temblor del dedo no la haga aparecer y desaparecer.
      if (Math.abs(dy) < 8) return;
      setHidden(dy > 0);
      lastY = y;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      io.disconnect();
      window.removeEventListener('scroll', onScroll);
    };
  }, [isMenuOpen, pathname]);

  const isActive = (href: string) =>
    href === '/' ? currentPath === '/' : currentPath.startsWith(href);

  return (
    <header
      className="atelier-header relative text-white sticky top-0 z-50"
      data-hidden={hidden ? 'true' : 'false'}
      onFocus={() => setHidden(false)}
    >
      <div className="w-full px-5">
        <div className="grid h-14 grid-cols-[2.75rem_1fr_2.75rem] items-center lg:hidden">
          <button
            type="button"
            onClick={() => setIsMenuOpen((open) => !open)}
            aria-label={isMenuOpen ? 'Cerrar menu' : 'Abrir menu'}
            aria-expanded={isMenuOpen}
            className="inline-flex h-11 w-11 items-center justify-center border border-neutral-700 text-white hover:border-white transition-colors focus:outline-none focus:ring-2 focus:ring-white focus:ring-offset-2 focus:ring-offset-neutral-900"
          >
            <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              {isMenuOpen ? (
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18 18 6M6 6l12 12" />
              ) : (
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 7h16M4 12h16M4 17h16" />
              )}
            </svg>
          </button>

          <HeaderLogo href={homeHref} onClick={closeMenu} align="center" className="justify-self-center" />

          <div className="justify-self-end">
            <CartButton />
          </div>
        </div>

        <div className="hidden h-16 grid-cols-[1fr_auto_1fr] items-center gap-4 lg:grid xl:gap-6">
          <HeaderLogo href={homeHref} onClick={closeMenu} className="justify-self-start" />

          <nav className="flex justify-center gap-4 whitespace-nowrap xl:gap-8">
            {navItems.map((item) => (
              <Link
                key={item.href}
                href={marketPath(market, item.href)}
                className="text-sm text-neutral-300 hover:text-white transition-colors border-b border-transparent hover:border-[var(--alcohn-bronze)]"
              >
                {item.label}
              </Link>
            ))}
            <Link href={marketPath(market, '/sobre-alcohn')} className="text-sm text-neutral-300 hover:text-white transition-colors border-b border-transparent hover:border-[var(--alcohn-bronze)]">
              Sobre Alcohn
            </Link>
            <Link href={marketPath(market, '/contacto')} className="text-sm text-neutral-300 hover:text-white transition-colors border-b border-transparent hover:border-[var(--alcohn-bronze)]">
              Contacto
            </Link>
          </nav>

          <div className="flex items-center justify-self-end gap-3">
            <MarketSwitcher variant="compact" />
            <CartButton />
            <ActionButton
              href={designHref}
              variant="secondary"
              className="h-11 whitespace-nowrap bg-white text-neutral-900 border-white hover:border-[var(--alcohn-bronze)] hover:bg-[var(--alcohn-paper)] text-xs px-4"
            >
              Diseñar sello
            </ActionButton>
          </div>
        </div>
      </div>

      {isMenuOpen && (
        <button
          type="button"
          aria-label="Cerrar menu"
          onClick={closeMenu}
          className="lg:hidden fixed inset-0 top-14 z-40 bg-black/55 backdrop-blur-sm"
        />
      )}

      {isMenuOpen && (
        <nav
          className="lg:hidden absolute left-0 right-0 top-14 z-50 border-t border-neutral-800 bg-[rgba(17,16,14,0.98)] shadow-[0_20px_50px_rgba(0,0,0,0.45)]"
          aria-label="Navegacion mobile"
        >
          <div className="w-full px-5 py-4 space-y-1">
            <Link
              href={designHref}
              onClick={closeMenu}
              className="flex min-h-[52px] items-center justify-between border border-[var(--alcohn-bronze)] bg-[var(--alcohn-bronze)]/12 px-4 text-sm font-semibold uppercase tracking-wide text-white"
            >
              Diseñar mi sello
              <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
              </svg>
            </Link>
            <div className="px-1 py-2">
              <MarketSwitcher className="w-full" />
            </div>
            <div className="grid">
              {navItems.map((item) => {
                const active = isActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={marketPath(market, item.href)}
                    onClick={closeMenu}
                    className={`flex min-h-[48px] items-center border-b border-white/8 px-1 text-[15px] transition-colors ${
                      active ? 'text-white font-semibold' : 'text-neutral-200 hover:text-white'
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
              <Link
                href={marketPath(market, '/sobre-alcohn')}
                onClick={closeMenu}
                className={`flex min-h-[48px] items-center border-b border-white/8 px-1 text-[15px] transition-colors ${
                  isActive('/sobre-alcohn') ? 'text-white font-semibold' : 'text-neutral-200 hover:text-white'
                }`}
              >
                Sobre Alcohn
              </Link>
              <Link
                href={marketPath(market, '/contacto')}
                onClick={closeMenu}
                className={`flex min-h-[48px] items-center px-1 text-[15px] transition-colors ${
                  isActive('/contacto') ? 'text-white font-semibold' : 'text-neutral-200 hover:text-white'
                }`}
              >
                Contacto
              </Link>
            </div>
          </div>
        </nav>
      )}

      <ScrollProgressBar />
    </header>
  );
}
