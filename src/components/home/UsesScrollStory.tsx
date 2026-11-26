'use client';

import { Fragment, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';

/*
 * "Usos, materiales y oficios" (desktop) contado con el scroll. Un escenario fijo a pantalla
 * completa sobre una pista alta:
 *   1. El título, a todo el ancho: cada palabra sube desde una máscara y al irse sale hacia arriba.
 *   2. El texto, del mismo tamaño y en gris claro, se va "cargando" como una barra: una máscara
 *      oscura recorre las líneas de izquierda a derecha, letra por letra (puede quedar a mitad).
 *   3. Se va el texto y aparecen los oficios, como un hover, ocupando toda la pantalla.
 */

export type UseBlock = {
  oficio: string;
  material: string;
  image: string;
  alt: string;
  href: string;
  priceLabel: string;
};

const TITLE = 'Sellos para cada oficio y material.';
const TEXT =
  'Un mismo sello se puede utilizar en diferentes materiales, permitiéndote resolver varias partes de tu producto.';

/** Tramos del avance (0–1). */
const T = {
  titleIn: [0, 0.09],
  titleOut: [0.14, 0.22],
  textIn: [0.21, 0.26],
  fill: [0.26, 0.6],
  textOut: [0.64, 0.7],
  grid: [0.68, 0.84],
} as const;

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smoothT = (t: number) => t * t * (3 - 2 * t);
const smooth = ([a, b]: readonly [number, number], v: number) => smoothT(clamp01((v - a) / (b - a)));

const LIGHT = '#d4d0c8';
const DARK = '#11100e';

/** Tamaños: a todo el ancho de la pantalla. */
const TITLE_SIZE = 'clamp(3.75rem, 7.2vw, 9rem)';
const TEXT_SIZE = 'clamp(3rem, 5.3vw, 6.6rem)';

export default function UsesScrollStory({ blocks, className = '' }: { blocks: UseBlock[]; className?: string }) {
  const trackRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const measureRef = useRef<HTMLParagraphElement>(null);
  const titleWords = TITLE.split(' ');
  const textWords = TEXT.split(' ');
  // Líneas del texto tal como las corta el navegador (se miden en el cliente).
  const [lines, setLines] = useState<string[]>([TEXT]);

  // Medir cómo se corta el texto en líneas (para que la "barra" recorra línea por línea).
  useEffect(() => {
    const measure = measureRef.current;
    const stage = stageRef.current;
    if (!measure || !stage) return;
    const run = () => {
      const spans = Array.from(measure.querySelectorAll<HTMLElement>('span'));
      const out: string[] = [];
      let top = -1;
      for (const s of spans) {
        if (Math.abs(s.offsetTop - top) > 4) {
          out.push(s.textContent ?? '');
          top = s.offsetTop;
        } else {
          out[out.length - 1] += ` ${s.textContent ?? ''}`;
        }
      }
      setLines((prev) => (prev.join('|') === out.join('|') ? prev : out));
    };
    run();
    document.fonts?.ready.then(run).catch(() => {});
    const ro = new ResizeObserver(run);
    ro.observe(stage);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const track = trackRef.current;
    const stage = stageRef.current;
    if (!track || !stage) return;
    const eyebrow = stage.querySelector<HTMLElement>('[data-uses-eyebrow]')!;
    const titleWordEls = Array.from(stage.querySelectorAll<HTMLElement>('[data-tw]'));
    const text = stage.querySelector<HTMLElement>('[data-uses-text]')!;
    const lineEls = Array.from(stage.querySelectorAll<HTMLElement>('[data-line]'));
    const cards = Array.from(stage.querySelectorAll<HTMLElement>('[data-use-card]'));
    const grid = stage.querySelector<HTMLElement>('[data-uses-grid]')!;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const widths = lineEls.map((el) => el.offsetWidth);
    const total = widths.reduce((a, b) => a + b, 0) || 1;

    let raf = 0;
    let shown = -1;
    let last = performance.now();

    const progress = () => {
      const rect = track.getBoundingClientRect();
      const stageTop = stage.getBoundingClientRect().top - rect.top;
      const travel = rect.height - stage.offsetHeight;
      return travel > 0 ? clamp01(stageTop / travel) : 0;
    };

    const draw = (p: number) => {
      // 1. Título: las palabras suben desde su máscara, de a una; al irse salen hacia arriba.
      const tin = clamp01((p - T.titleIn[0]) / (T.titleIn[1] - T.titleIn[0]));
      const tout = clamp01((p - T.titleOut[0]) / (T.titleOut[1] - T.titleOut[0]));
      const n = titleWordEls.length;
      titleWordEls.forEach((el, i) => {
        const d = (i / n) * 0.5;
        const a = smoothT(clamp01((tin - d) / 0.5));
        const b = smoothT(clamp01((tout - d) / 0.5));
        el.style.transform = `translateY(${((1 - a) * 125 - b * 125).toFixed(1)}%)`;
      });
      eyebrow.style.opacity = String(smoothT(tin) * (1 - smoothT(tout)));

      // 2. Texto: entra, se "carga" como una barra continua y se va.
      const tIn = smooth(T.textIn, p);
      const tGone = smooth(T.textOut, p);
      text.style.opacity = String(tIn * (1 - tGone));
      text.style.transform = `translateY(${((1 - tIn) * 40 - tGone * 40).toFixed(1)}px)`;
      const filled = clamp01((p - T.fill[0]) / (T.fill[1] - T.fill[0])) * total;
      let acc = 0;
      lineEls.forEach((el, i) => {
        const w = widths[i] || 1;
        const pct = clamp01((filled - acc) / w) * 100;
        acc += w;
        el.style.setProperty('--fill', `${pct.toFixed(2)}%`);
      });

      // 3. Oficios: aparecen de a uno, como un hover (fundido y se asientan del 106 %).
      const g = clamp01((p - T.grid[0]) / (T.grid[1] - T.grid[0]));
      grid.style.pointerEvents = g > 0.6 ? 'auto' : 'none';
      grid.style.visibility = g > 0 ? 'visible' : 'hidden';
      cards.forEach((card, i) => {
        const start = (i / Math.max(1, cards.length)) * 0.55;
        const e = smoothT(clamp01((g - start) / 0.45));
        card.style.opacity = e.toFixed(3);
        card.style.transform = `scale(${(1.06 - 0.06 * e).toFixed(4)})`;
      });
    };

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const target = progress();
      const next = shown < 0 || reduced ? target : shown + (target - shown) * Math.min(1, dt * 9);
      shown = Math.abs(next - target) < 0.0005 ? target : next;
      draw(shown);
      raf = requestAnimationFrame(frame);
    };

    let running = false;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !running) {
          running = true;
          last = performance.now();
          raf = requestAnimationFrame(frame);
        } else if (!entry.isIntersecting && running) {
          running = false;
          cancelAnimationFrame(raf);
        }
      },
      { rootMargin: '100px 0px' }
    );
    io.observe(track);
    draw(progress());
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [lines]);

  const cols = 3;
  const rows = Math.ceil(blocks.length / cols);

  return (
    <div ref={trackRef} className={`relative h-[450vh] ${className}`}>
      <div ref={stageRef} className="sticky top-16 h-[calc(100svh-4rem)] w-full overflow-hidden">
        {/* 1. Título */}
        <div className="absolute inset-0 flex flex-col items-center justify-center px-10 text-center">
          <p data-uses-eyebrow className="craft-label mb-8" style={{ opacity: 0 }}>
            Usos, materiales y oficios
          </p>
          <h2
            className="font-semibold tracking-[-0.035em] text-neutral-950"
            style={{ fontSize: TITLE_SIZE, lineHeight: 1 }}
          >
            {titleWords.map((word, i) => (
              <Fragment key={`${word}-${i}`}>
                <span className="inline-block overflow-hidden pb-[0.1em] align-bottom">
                  <span data-tw className="inline-block" style={{ transform: 'translateY(125%)' }}>
                    {word}
                  </span>
                </span>
                {i < titleWords.length - 1 ? ' ' : ''}
              </Fragment>
            ))}
          </h2>
        </div>

        {/* 2. Texto que se "carga" con el scroll */}
        <div
          data-uses-text
          className="absolute inset-0 flex items-center justify-center px-10 text-center"
          style={{ opacity: 0 }}
        >
          <p
            className="font-semibold tracking-[-0.03em]"
            style={{ fontSize: TEXT_SIZE, lineHeight: 1.06 }}
            aria-label={TEXT}
          >
            {lines.map((line, i) => (
              <span key={`${line}-${i}`} className="block" aria-hidden="true">
                <span
                  data-line
                  className="inline-block"
                  style={{
                    backgroundImage: `linear-gradient(90deg, ${DARK} var(--fill, 0%), ${LIGHT} var(--fill, 0%))`,
                    WebkitBackgroundClip: 'text',
                    backgroundClip: 'text',
                    color: 'transparent',
                  }}
                >
                  {line}
                </span>
              </span>
            ))}
          </p>
          {/* Copia invisible para medir dónde corta las líneas el navegador. */}
          <p
            ref={measureRef}
            aria-hidden="true"
            className="pointer-events-none invisible absolute inset-x-10 font-semibold tracking-[-0.03em]"
            style={{ fontSize: TEXT_SIZE, lineHeight: 1.06 }}
          >
            {textWords.map((word, i) => (
              <span key={`${word}-${i}`}>{word} </span>
            ))}
          </p>
        </div>

        {/* 3. Oficios a pantalla completa */}
        <div
          data-uses-grid
          className="absolute inset-0 grid gap-[2px]"
          style={{
            gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
            gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`,
            visibility: 'hidden',
          }}
        >
          {blocks.map((block, index) => (
            <Link
              key={`${block.oficio}-${block.material}`}
              href={block.href}
              data-use-card
              className="group relative overflow-hidden text-white"
              style={{ opacity: 0 }}
            >
              <Image
                src={block.image}
                alt={block.alt}
                fill
                sizes="34vw"
                className="object-cover transition-transform duration-700 group-hover:scale-[1.05]"
              />
              <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(17,16,14,0.1)_0%,rgba(17,16,14,0.45)_60%,rgba(17,16,14,0.78)_100%)] transition-opacity duration-300 group-hover:opacity-80" />
              {/* Trama de grilla sobre la foto. */}
              <div className="absolute inset-0 opacity-35 mix-blend-screen [background-image:linear-gradient(to_right,rgba(255,255,255,0.18)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.14)_1px,transparent_1px)] [background-size:64px_64px]" />
              <p className="absolute left-6 top-5 text-[11px] font-semibold uppercase tracking-wider text-white/70">
                {String(index + 1).padStart(2, '0')}
              </p>
              <div className="absolute inset-x-6 bottom-5">
                <h3 className="text-3xl font-semibold leading-tight tracking-tight xl:text-4xl">{block.oficio}</h3>
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                  <p className="text-xs font-semibold uppercase text-white/75">{block.material}</p>
                  <p className="text-xs font-semibold text-white/85">{block.priceLabel}</p>
                  <p className="text-xs font-semibold uppercase text-white/80 opacity-0 transition-opacity duration-200 group-hover:opacity-100">
                    Ver guía específica →
                  </p>
                </div>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
