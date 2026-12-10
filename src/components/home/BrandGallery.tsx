'use client';

import Image from 'next/image';
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { galleryBrands, galleryOrder } from '@/data/brandGallery';

/*
 * "En nosotros confían…": galería de marcas a pantalla completa.
 *
 * Retícula (desktop, ≥ 1024): 8 columnas × 4 filas que llenan la pantalla debajo del header, con
 * márgenes de 20 px (los mismos del header y del botón de WhatsApp). El campo central 4 × 2
 * (columnas 3–6, filas 2–3) es del título; las 24 celdas restantes son las obras de la galería.
 * Cada logo se escala por área óptica (mismo "peso" visual, sea ancho o compacto) y queda centrado
 * en su celda con aire alrededor. Puntos finos marcan las intersecciones de la retícula, salvo
 * adentro del título. Celular: una pantalla, como en desktop: 3 columnas × 6 filas, el título en las
 * dos del medio y 6 logos arriba y 6 abajo; cada celda rota entre varias marcas (se ven todas sin
 * scrollear). Tablet: el título arriba y todas las marcas en 4 columnas. Con más de 24 marcas, en
 * desktop algunas celdas también turnan dos marcas.
 */

const trustWords = ['marcas nacionales', 'importantes talleres', 'empresas reconocidas', 'artesanos', 'emprendedores'];
const longestTrustWord = trustWords.reduce((a, w) => (w.length > a.length ? w : a), trustWords[0]);

const COLS = 8;
/** Celular: celdas visibles (6 arriba y 6 abajo del título); cada una rota con las marcas +12, +24… */
const MOBILE_SLOTS = 12;
/** Desktop: celdas alrededor del título; las marcas que sobran rotan con las primeras (+24). */
const DESKTOP_SLOTS = 24;
const SWAP_MS = 6000;
const ROWS = 4;
/** Intersecciones interiores del título (líneas 3–5 en x, línea 2 en y): ahí no van cruces. */
const insideTitle = (i: number, j: number) => i > 2 && i < 6 && j === 2;

function useTypewriter() {
  const [wordIndex, setWordIndex] = useState(0);
  const [visible, setVisible] = useState(trustWords[0].length);
  const [deleting, setDeleting] = useState(false);
  const word = trustWords[wordIndex];
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const complete = visible === word.length;
    const empty = visible === 0;
    const delay = complete && !deleting ? 1400 : empty && deleting ? 220 : deleting ? 34 : 58;
    const timer = window.setTimeout(() => {
      if (complete && !deleting) return setDeleting(true);
      if (empty && deleting) {
        setDeleting(false);
        setWordIndex((i) => (i + 1) % trustWords.length);
        return;
      }
      setVisible((v) => v + (deleting ? -1 : 1));
    }, delay);
    return () => window.clearTimeout(timer);
  }, [word.length, deleting, visible]);
  return word.slice(0, visible);
}

export default function BrandGallery() {
  const typed = useTypewriter();
  const ref = useRef<HTMLElement>(null);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setInView(true);
          io.disconnect();
        }
      },
      { threshold: 0.25 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Las celdas, en el orden de la retícula.
  const cells = useMemo(() => galleryOrder.map((key, index) => ({ brand: galleryBrands[key], index })), []);

  // Lugares visibles según el ancho: 12 en celular, 24 en desktop; en tablet entran todas.
  const [slots, setSlots] = useState(DESKTOP_SLOTS);
  useEffect(() => {
    const mobile = window.matchMedia('(max-width: 767px)');
    const desktop = window.matchMedia('(min-width: 1024px)');
    const update = () => setSlots(mobile.matches ? MOBILE_SLOTS : desktop.matches ? DESKTOP_SLOTS : Infinity);
    update();
    mobile.addEventListener('change', update);
    desktop.addEventListener('change', update);
    return () => {
      mobile.removeEventListener('change', update);
      desktop.removeEventListener('change', update);
    };
  }, []);

  // Las celdas que tienen más de una marca las turnan (fundido) cada SWAP_MS.
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!inView || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = window.setInterval(() => setTick((t) => t + 1), SWAP_MS);
    return () => window.clearInterval(timer);
  }, [inView]);

  /** Marcas que se turnan en la celda `index` (la primera es la propia). */
  const layersFor = (index: number) => {
    const layers = [cells[index]];
    if (index < slots) for (let k = index + slots; k < cells.length; k += slots) layers.push(cells[k]);
    return layers;
  };

  // Entrada: de a una, desde el título hacia afuera (anillos de la retícula).
  const delayFor = (index: number) => {
    const slots: [number, number][] = [];
    for (let r = 0; r < ROWS; r += 1)
      for (let c = 0; c < COLS; c += 1) if (!(r >= 1 && r <= 2 && c >= 2 && c <= 5)) slots.push([c, r]);
    const [c, r] = slots[index] ?? [0, 0];
    const ring = Math.max(Math.abs(c - 3.5) - 2, Math.abs(r - 1.5) - 1, 0);
    return Math.round(ring * 140 + ((c * 7 + r * 3) % 5) * 40);
  };

  return (
    <section
      ref={ref}
      data-in={inView}
      aria-labelledby="marcas-titulo"
      className="brand-gallery relative border-y border-[var(--alcohn-line)] bg-[var(--alcohn-paper)] max-md:h-[calc(100svh-3.5rem)] max-md:min-h-[560px] lg:h-[calc(100svh-4rem)] lg:min-h-[640px]"
    >
      <div className="relative h-full px-4 lg:px-5 lg:py-5">
        <div className="relative grid h-full grid-cols-3 max-md:grid-rows-6 md:grid-cols-4 lg:grid-cols-8 lg:grid-rows-4">
          {/* Puntos en las intersecciones (desktop). */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 max-lg:hidden">
            {Array.from({ length: (COLS + 1) * (ROWS + 1) }, (_, k) => {
              const i = k % (COLS + 1);
              const j = Math.floor(k / (COLS + 1));
              if (insideTitle(i, j)) return null;
              return (
                <span
                  key={k}
                  className="brand-gallery__cross"
                  style={{ left: `${(i / COLS) * 100}%`, top: `${(j / ROWS) * 100}%` }}
                />
              );
            })}
          </div>

          {/* Título: campo central 4 × 2. */}
          <div className="col-span-3 flex flex-col items-center justify-center px-2 text-center max-md:row-span-2 max-md:row-start-3 md:col-span-4 md:py-20 lg:col-span-4 lg:col-start-3 lg:row-span-2 lg:row-start-2 lg:py-0">
            <p className="craft-label mb-5">Trabajos reales</p>
            <h2
              id="marcas-titulo"
              className="text-[2.1rem] font-semibold leading-[1.02] tracking-tight text-neutral-950 md:text-6xl lg:text-[clamp(2.5rem,3.7vw,4.5rem)] lg:leading-[0.98]"
            >
              <span className="block">En nosotros</span>
              <span className="block">confían</span>
              <span className="logo-cloud-typed-line block lg:whitespace-nowrap">
                <span aria-hidden="true" className="logo-cloud-typed-line__reserve">
                  {longestTrustWord}
                </span>
                <span className="logo-cloud-typed-line__value text-neutral-950/72">
                  {typed}
                  <span className="type-caret">|</span>
                </span>
              </span>
            </h2>
          </div>

          {/* Obras: una marca por celda. */}
          {cells.map(({ brand, index }) => {
            const layers = layersFor(index);
            const active = layers.length > 1 ? tick % layers.length : 0;
            return (
              <figure
                key={`${brand.slug}-${index}`}
                className={`brand-gallery__cell group relative m-0 overflow-hidden md:aspect-[4/3] lg:aspect-auto ${
                  index >= DESKTOP_SLOTS ? 'lg:hidden' : ''
                } ${index >= MOBILE_SLOTS ? 'max-md:hidden' : ''}`}
                style={{ '--d': `${delayFor(index)}ms`, '--i': index } as CSSProperties}
                tabIndex={brand.photo || brand.use ? 0 : undefined}
              >
                {brand.photo ? (
                  <Image
                    src={brand.photo}
                    alt={`${brand.name}${brand.use ? `: ${brand.use.toLowerCase()}` : ''} con sello Alcohn`}
                    fill
                    sizes="(min-width: 1024px) 13vw, 34vw"
                    className="brand-gallery__photo object-cover"
                  />
                ) : null}
                {layers.map((layer, k) => (
                  <div
                    key={layer.brand.slug}
                    aria-hidden={k > 0 ? true : undefined}
                    data-on={k === active}
                    className={`${k === 0 ? 'brand-gallery__main' : 'brand-gallery__alt'} absolute inset-0 flex items-center justify-center`}
                  >
                    <Image
                      src={layer.brand.logo}
                      alt={k === 0 ? layer.brand.name : ''}
                      width={Math.round(200 * Math.sqrt(layer.brand.ar))}
                      height={Math.round(200 / Math.sqrt(layer.brand.ar))}
                      className="brand-gallery__logo"
                      style={
                        { '--ar': layer.brand.ar, '--sqar': Math.sqrt(layer.brand.ar).toFixed(3) } as CSSProperties
                      }
                    />
                  </div>
                ))}
                {brand.use ? (
                  <figcaption className="brand-gallery__label">
                    <span className="brand-gallery__use">{brand.use}</span>
                  </figcaption>
                ) : null}
              </figure>
            );
          })}
        </div>
      </div>
    </section>
  );
}
