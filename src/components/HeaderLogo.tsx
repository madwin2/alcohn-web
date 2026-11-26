'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { AlcohnIsologo } from './brand/AlcohnLogo';

const SCROLL_THRESHOLD = 80;
const LETTERS = ['A', 'L', 'C', 'O', 'H', 'N'] as const;

const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/**
 * Marca del header: muestra el nombre "ALCOHN" arriba de todo y pasa al isologo al scrollear.
 * Al bajar, las letras L-C-O-H-N se deslizan de a una hacia la izquierda y se esconden
 * debajo de la A; después la A se difumina achicándose y aparece el isologo creciendo con
 * rebote elástico. Al subir, la secuencia se invierte. La coreografía vive en globals.css
 * (`.header-logo`).
 */
export default function HeaderLogo({
  href,
  onClick,
  className = '',
  align = 'start',
}: {
  href: string;
  onClick?: () => void;
  className?: string;
  /** Dónde se ubica el isologo respecto del nombre: al inicio (desktop) o centrado (mobile). */
  align?: 'start' | 'center';
}) {
  const [scrolled, setScrolled] = useState(false);
  const [ready, setReady] = useState(false);
  const [offsets, setOffsets] = useState<number[]>(() => LETTERS.map(() => 0));
  const wordRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const update = () => setScrolled(window.scrollY > SCROLL_THRESHOLD);
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, []);

  // Mide cuánto tiene que viajar cada letra para quedar debajo del punto de colapso:
  // el centro de la A (desktop) o el centro de la palabra (mobile, donde el isologo va centrado).
  useIsoLayoutEffect(() => {
    const word = wordRef.current;
    if (!word) return;
    const measure = () => {
      const spans = Array.from(word.querySelectorAll<HTMLSpanElement>('[data-letter]'));
      if (spans.length !== LETTERS.length) return;
      const centers = spans.map((s) => s.offsetLeft + s.offsetWidth / 2);
      const target = align === 'center' ? word.offsetWidth / 2 : centers[0];
      setOffsets(centers.map((c) => target - c));
      setReady(true);
    };
    measure();
    document.fonts?.ready.then(measure).catch(() => {});
    const ro = new ResizeObserver(measure);
    ro.observe(word);
    return () => ro.disconnect();
  }, [align]);

  return (
    <Link
      href={href}
      onClick={onClick}
      aria-label="Alcohn, ir al inicio"
      data-state={scrolled ? 'mark' : 'word'}
      data-ready={ready ? '' : undefined}
      data-align={align}
      className={`header-logo relative inline-flex h-11 items-center text-white transition-colors hover:text-neutral-300 ${className}`}
    >
      <span
        ref={wordRef}
        aria-hidden="true"
        className="header-logo__word relative inline-flex text-sm font-semibold uppercase tracking-[0.14em]"
      >
        {LETTERS.map((letter, i) => (
          <span
            key={letter}
            data-letter={letter}
            className={i === 0 ? 'header-logo__a' : 'header-logo__letter'}
            style={
              {
                '--dx': `${offsets[i]}px`,
                // Orden escalonado: la L primero (la más cercana a la A), la N última.
                '--i': i - 1,
              } as React.CSSProperties
            }
          >
            {letter}
          </span>
        ))}
      </span>
      <span
        aria-hidden="true"
        className={`header-logo__mark pointer-events-none absolute top-1/2 ${
          align === 'center' ? 'left-1/2' : 'left-0'
        }`}
      >
        <AlcohnIsologo className="block h-7 w-auto" />
      </span>
    </Link>
  );
}
