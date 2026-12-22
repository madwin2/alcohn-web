'use client';

import { useEffect, useRef, useState } from 'react';
import BrandGallery from './BrandGallery';
import type { StampRain as Engine } from './stampRainEngine';

/*
 * "Más de 8000 sellos hechos": con el scroll caen sellos reales en 3D hasta tapar la pantalla
 * (ver stampRainEngine.ts) y, con la pila completa, la frase cruza por abajo de derecha a
 * izquierda, con letras de un cuarto de pantalla, hasta irse entera. Ahí se abre el piso, los
 * sellos caen fuera de la hoja y detrás aparece "En nosotros confían…" con los logos.
 * El 3D, la física y los diseños se descargan recién al acercarse.
 */

const TEXT = 'Más de 8000 sellos hechos';
/** Tramos del scroll (0 a 1): llenado, frase, y desde `drop` caen los sellos y quedan las marcas. */
const T = { fill: [0, 0.29], text: [0.31, 0.79], drop: 0.8 } as const;
/** Espera entre que se abre el piso y aparecen las marcas (los sellos ya van cayendo). */
const REVEAL_MS = 550;
/** Alto de las mayúsculas de Inter: 0,727 del tamaño de letra → 1/4 de pantalla. */
const LETTER = 'calc(25svh / 0.727)';

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const span = ([a, b]: readonly [number, number], v: number) => clamp01((v - a) / (b - a));

export default function StampRain({ className = '' }: { className?: string }) {
  const trackRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLHeadingElement>(null);
  const [brands, setBrands] = useState(false);

  useEffect(() => {
    const track = trackRef.current;
    const stage = stageRef.current;
    const host = hostRef.current;
    const text = textRef.current;
    if (!track || !stage || !host || !text) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const mobile = window.matchMedia('(max-width: 767px), (pointer: coarse)').matches;

    let engine: Engine | null = null;
    let gone = false;
    let asked = false;
    let onScreen = false;
    let raf = 0;
    let shown = -1;
    let last = 0;
    let dropped = false;
    let revealTimer = 0;

    const load = async () => {
      if (asked) return;
      asked = true;
      try {
        const { createStampRain } = await import('./stampRainEngine');
        if (gone) return;
        const made = await createStampRain(host, mobile);
        if (gone) return made.dispose();
        engine = made;
        if (reduced) return engine.fillNow();
        if (dropped) engine.drop();
        engine.setVisible(onScreen);
      } catch {
        // Sin WebGL o sin red no hay sellos detrás: la frase va en negro para que se lea sobre el blanco.
        text.style.color = 'var(--alcohn-ink)';
        text.style.textShadow = 'none';
      }
    };

    const progress = () => {
      const rect = track.getBoundingClientRect();
      const travel = rect.height - stage.offsetHeight;
      return travel > 0 ? clamp01((stage.getBoundingClientRect().top - rect.top) / travel) : 0;
    };
    const draw = (p: number) => {
      const t = span(T.text, p);
      const w = stage.clientWidth;
      // Un 5 % más que su ancho: el interletrado negativo deja asomar el borde de la última letra.
      text.style.transform = `translate3d(${(w - (w + text.offsetWidth * 1.05) * t).toFixed(1)}px,0,0)`;
      text.style.visibility = t > 0 && t < 1 ? 'visible' : 'hidden';
      setDropped(p >= T.drop);
    };
    /** Pasado el final de la frase caen todos y aparecen las marcas; al volver, llueve de nuevo. */
    const setDropped = (v: boolean) => {
      if (v === dropped) return;
      dropped = v;
      window.clearTimeout(revealTimer);
      if (v) {
        engine?.drop();
        revealTimer = window.setTimeout(() => setBrands(true), REVEAL_MS);
      } else {
        engine?.reset();
        setBrands(false);
      }
    };
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const target = progress();
      if (!dropped) engine?.setFill(span(T.fill, target));
      const next = shown < 0 ? target : shown + (target - shown) * Math.min(1, dt * 10);
      const settled = Math.abs(next - target) < 0.0003 ? target : next;
      if (settled === shown) return;
      shown = settled;
      draw(shown);
    };

    const near = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        near.disconnect();
        void load();
      },
      { rootMargin: '150% 0px' }
    );
    near.observe(track);

    const view = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      if (reduced) return;
      engine?.setVisible(onScreen);
      cancelAnimationFrame(raf);
      if (onScreen) {
        last = performance.now();
        shown = -1;
        raf = requestAnimationFrame(frame);
      } else if (entry.boundingClientRect.top > 0) {
        // Volvió para arriba: la próxima vez cae de nuevo, con otros sellos.
        engine?.reset();
      }
    });
    view.observe(track);
    if (reduced) setBrands(true);
    else draw(progress());

    return () => {
      gone = true;
      near.disconnect();
      view.disconnect();
      cancelAnimationFrame(raf);
      window.clearTimeout(revealTimer);
      engine?.dispose();
    };
  }, []);

  return (
    <section
      ref={trackRef}
      aria-labelledby="sellos-hechos"
      className={`relative h-[860svh] border-b border-[var(--alcohn-line)] bg-white motion-reduce:h-auto ${className}`}
    >
      <div
        ref={stageRef}
        className="sticky top-0 h-[100svh] w-full overflow-hidden motion-reduce:static motion-reduce:flex motion-reduce:!h-auto motion-reduce:flex-col-reverse md:top-14 md:h-[calc(100svh-3.5rem)] lg:top-16 lg:h-[calc(100svh-4rem)]"
      >
        {/* Detrás: las marcas, que quedan a la vista cuando caen los sellos. */}
        <div className="absolute inset-0 motion-reduce:relative motion-reduce:h-[100svh]">
          <BrandGallery reveal={brands} />
        </div>
        <div className="pointer-events-none absolute inset-0 overflow-hidden motion-reduce:relative motion-reduce:h-[90svh]">
          <div ref={hostRef} aria-hidden="true" className="absolute inset-0" />
          <h2
            ref={textRef}
            id="sellos-hechos"
            className="absolute bottom-[6svh] left-0 whitespace-nowrap font-semibold uppercase tracking-[-0.045em] text-white will-change-transform motion-safe:translate-x-[100vw] motion-reduce:whitespace-normal motion-reduce:px-[4vw] motion-reduce:!text-6xl"
            style={{ fontSize: LETTER, lineHeight: 0.8, textShadow: '0 0.02em 0.14em rgba(40, 26, 8, 0.38)' }}
          >
            {TEXT}
          </h2>
        </div>
      </div>
    </section>
  );
}
