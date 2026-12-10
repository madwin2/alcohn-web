/**
 * "Sumar otro sello" en la página del pedido: sellos para sumar con un clic, con precio.
 * Hoy salen de lo que sabemos del pedido:
 *  - Su mismo logo en otra medida: si el sello es grande (4 cm o más de lado largo y la mitad
 *    sigue legible), una versión a la mitad para etiquetas y piezas chicas; si no, una más
 *    grande (6 cm de lado largo o 1,6 veces, hasta 10 cm).
 *  - Sellos listos, mechados por pedido: Hecho a Mano / Hecho en Argentina (marca de origen) y
 *    Escudo Nacional / Sol de Mayo (patrios), en la medida más parecida a la suya.
 * El precio es el de transferencia del cotizador (se suma al saldo del pedido).
 */

import { COLLECTION_LABELS, getSizeLabel, getStandardStampBySlug } from '@/data/standardStamps';
import { isValidStampSizeMm } from '@/lib/cotizador/stampSizeLimits';

export type StampOffer = {
  /** Id estable de la oferta: el servidor la vuelve a calcular y la busca por este id. */
  id: string;
  kind: 'version' | 'estandar';
  title: string;
  /** Por qué se la recomendamos, en una línea (va arriba, en bronce). */
  reason: string;
  /** Para qué sirve (en el cartel de confirmación). */
  pitch: string;
  image: string | null;
  widthMm: number;
  heightMm: number;
  sizeLabel: string;
  /** Precio por transferencia (ARS). */
  priceArs: number;
  /** Sello del pedido del que sale el logo (solo `version`, si ya está en la base). */
  sourceId: string | null;
  /** Sello estándar (solo `estandar`). */
  slug: string | null;
  /** Para el carrito/sellos (solo `estandar`). */
  collection: string | null;
  /**
   * Hay dibujo para armar la muestra sobre su material (`/api/orders/[id]/oferta-mockup`):
   * su logo (vector o la muestra de la compra) o el diseño del sello patrio.
   */
  mockup: boolean;
  /** Medidas del sello patrio (solo `estandar`), para elegir otra en el cartel. */
  sizes?: { label: string; widthMm: number; heightMm: number }[];
};

/**
 * Rango del lado largo (mm) para la versión de su logo, con la proporción del logo y dentro de
 * lo que se fabrica (`isValidStampSizeMm`). Hasta 10 cm en el deslizable.
 */
export function versionRange(widthMm: number, heightMm: number): { minLong: number; maxLong: number } {
  const long = Math.max(widthMm, heightMm);
  const short = Math.min(widthMm, heightMm);
  const k = long / short;
  return {
    minLong: Math.ceil(Math.max(15, 5 * k)),
    maxLong: Math.floor(Math.min(100, 60 * k, 150)),
  };
}

/** Medida (mm) de la versión con ese lado largo, manteniendo la proporción del logo. */
export function versionSizeForLong(widthMm: number, heightMm: number, longMm: number): { w: number; h: number } {
  const k = longMm / Math.max(widthMm, heightMm);
  return { w: Math.round(widthMm * k), h: Math.round(heightMm * k) };
}

/** Diseño (negro sobre transparente) de los sellos patrios, para la muestra. Sin archivo: foto. */
export const STANDARD_ART: Record<string, string> = {
  'escudo-argentina': '/images/pedido-recomendados/escudo-nacional.svg',
  'sol-de-mayo': '/images/pedido-recomendados/sol-de-mayo.svg',
  'hecho-en-argentina': '/images/pedido-recomendados/hecho-en-argentina.svg',
  'hecho-a-mano': '/images/pedido-recomendados/hecho-a-mano.svg',
  'hecho-a-mano-linea': '/images/pedido-recomendados/hecho-a-mano-linea.svg',
  'hecho-a-mano-2-lineas': '/images/pedido-recomendados/hecho-a-mano-2-lineas.svg',
  'hecho-en-argentina-linea': '/images/pedido-recomendados/hecho-en-argentina-linea.svg',
  'hecho-en-argentina-2-lineas': '/images/pedido-recomendados/hecho-en-argentina-2-lineas.svg',
};

/**
 * Sellos que solo se ofrecen en la página del pedido (no están en el catálogo de estándar):
 * para marcar el producto terminado. El dibujo es el de `STANDARD_ART`.
 */
const PEDIDO_STANDARD: Record<string, { title: string; reason: string; description: string; sizesMm: [number, number][] }> = {
  'hecho-en-argentina': {
    title: 'Hecho en Argentina',
    reason: 'Para marcar tus productos',
    description: 'Sello redondo con el Sol de Mayo: para sumar origen a cada producto que hacés.',
    sizesMm: [
      [30, 30],
      [40, 40],
      [50, 50],
    ],
  },
  'hecho-a-mano': {
    title: 'Hecho a Mano',
    reason: 'Para marcar tus productos',
    description: 'Sello redondo para dejar claro en cada pieza que es trabajo artesanal.',
    sizesMm: [
      [25, 25],
      [30, 30],
      [40, 40],
    ],
  },
  'hecho-a-mano-linea': {
    title: 'Hecho a Mano (1 línea)',
    reason: 'Para marcar tus productos',
    description: 'El texto solo, en una línea: entra en costuras, bordes y etiquetas.',
    sizesMm: [
      [64, 5],
      [77, 6],
      [90, 7],
    ],
  },
  'hecho-a-mano-2-lineas': {
    title: 'Hecho a Mano (2 líneas)',
    reason: 'Para marcar tus productos',
    description: 'El texto solo, en dos líneas: compacto, para etiquetas y piezas chicas.',
    sizesMm: [
      [30, 11],
      [40, 15],
      [50, 18],
    ],
  },
  'hecho-en-argentina-linea': {
    title: 'Hecho en Argentina (1 línea)',
    reason: 'Para marcar tus productos',
    description: 'El texto solo, en una línea: entra en bordes, cintos y etiquetas.',
    sizesMm: [
      [94, 5],
      [113, 6],
      [132, 7],
    ],
  },
  'hecho-en-argentina-2-lineas': {
    title: 'Hecho en Argentina (2 líneas)',
    reason: 'Para marcar tus productos',
    description: 'El texto solo, en dos líneas: compacto, para etiquetas y piezas chicas.',
    sizesMm: [
      [30, 7],
      [40, 10],
      [50, 12],
    ],
  },
};

/** Material de la muestra según el uso del sello (los que sabe hacer el generador). */
export function offerMockupMaterial(usoSlug: string | null, material: string | null): 'cuero' | 'madera' | 'pan' | 'lacre' {
  if (usoSlug === 'para-pan') return 'pan';
  if (usoSlug === 'para-lacre') return 'lacre';
  if (usoSlug && ['para-madera', 'para-fruta', 'para-colmenas', 'para-ceramica'].includes(usoSlug)) return 'madera';
  if (!usoSlug && material === 'madera') return 'madera';
  return 'cuero';
}

export type StampOfferSource = {
  /** Sello del pedido con el logo (fila de `sellos`), si existe. */
  sourceId: string | null;
  title: string;
  /** Vector del sello (para la miniatura), si ya está. */
  vectorUrl: string | null;
  /** Medida del sello principal (mm). */
  stampMm: { width: number; height: number } | null;
  /** Para qué es (`para-cuero`…), si se sabe. */
  usoSlug: string | null;
  /** Hay logo para la muestra (vector del sello o la muestra que generó al comprar). */
  hasLogo: boolean;
};

const cm = (mm: number) => (mm / 10).toLocaleString('es-AR', { maximumFractionDigits: 1 });
const sizeText = (w: number, h: number) => `${cm(w)} × ${cm(h)} cm`;

/**
 * Sellos listos que se recomiendan, mechados por pedido (cada pedido ve una combinación,
 * siempre la misma): uno de "marca de origen" (Hecho a Mano / Hecho en Argentina) y uno patrio
 * (Escudo / Sol de Mayo). Para cuero y madera (artesanos) va primero el de marca de origen.
 */
function pickStandard(seed: string, usoSlug: string | null): string[] {
  let h = 0;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  // Dos de marca de origen que no se repitan: un "Hecho a Mano" y un "Hecho en Argentina",
  // cada uno en una de sus tres versiones (redondo, una línea, dos líneas).
  const mano = ['hecho-a-mano', 'hecho-a-mano-linea', 'hecho-a-mano-2-lineas'];
  const arg = ['hecho-en-argentina', 'hecho-en-argentina-2-lineas', 'hecho-en-argentina-linea'];
  const v = (h >>> 2) % 3;
  const origin = h % 2 ? [mano[v], arg[(v + 1) % 3]] : [arg[v], mano[(v + 1) % 3]];
  const patrio = (h >>> 1) % 2 ? ['escudo-argentina', 'sol-de-mayo'] : ['sol-de-mayo', 'escudo-argentina'];
  const artisan = !usoSlug || ['para-cuero', 'para-madera'].includes(usoSlug);
  return artisan ? [origin[0], patrio[0], origin[1], patrio[1]] : [patrio[0], origin[0], patrio[1], origin[1]];
}

/** Medida para la otra versión del mismo logo (null si no hay una que tenga sentido). */
function versionSize(mm: { width: number; height: number }): { w: number; h: number; smaller: boolean } | null {
  const long = Math.max(mm.width, mm.height);
  const short = Math.min(mm.width, mm.height);
  if (!(long > 0)) return null;
  // Más chico solo si sigue siendo legible (lado corto de al menos 1 cm a la mitad).
  const smaller = long >= 40 && short / 2 >= 10;
  // Chico: la mitad, sin bajar de 2 cm de lado largo. Grande: 6 cm de lado largo.
  const target = smaller ? Math.max(20, Math.round(long / 2)) : Math.min(100, Math.max(60, Math.round(long * 1.6)));
  if (smaller ? target >= long : target <= long) return null;
  const k = target / long;
  const w = Math.round(mm.width * k);
  const h = Math.round(mm.height * k);
  return isValidStampSizeMm(w, h) ? { w, h, smaller } : null;
}

export function buildStampOffers(
  src: StampOfferSource | null,
  cotizar: ((widthMm: number, heightMm: number) => number | null) | null,
  /** Para mechar los sellos listos entre pedidos (el id del pedido). */
  seed = ''
): StampOffer[] {
  if (!cotizar) return [];
  const offers: StampOffer[] = [];

  if (src?.stampMm) {
    const v = versionSize(src.stampMm);
    const price = v ? cotizar(v.w, v.h) : null;
    if (v && price && price > 0) {
      offers.push({
        id: `version-${v.w}x${v.h}`,
        kind: 'version',
        title: v.smaller ? 'Tu mismo logo, más chico' : 'Tu mismo logo, más grande',
        reason: `Tu sello es de ${sizeText(src.stampMm.width, src.stampMm.height)}`,
        pitch: v.smaller
          ? `El mismo diseño en ${sizeText(v.w, v.h)}: para etiquetas, billeteras y piezas chicas donde el grande no entra.`
          : `El mismo diseño en ${sizeText(v.w, v.h)}: para bolsos, cinturones, tablas y piezas grandes.`,
        image: src.vectorUrl,
        widthMm: v.w,
        heightMm: v.h,
        sizeLabel: sizeText(v.w, v.h),
        priceArs: price,
        sourceId: src.sourceId,
        slug: null,
        collection: null,
        mockup: src.hasLogo,
      });
    }
  }

  // Sellos listos: en la medida más parecida al sello del cliente (o la M).
  const refLong = src?.stampMm ? Math.max(src.stampMm.width, src.stampMm.height) : 40;
  for (const slug of pickStandard(seed, src?.usoSlug ?? null)) {
    const extra = PEDIDO_STANDARD[slug];
    if (extra) {
      const sizes = extra.sizesMm.map(([w, h]) => ({ label: sizeText(w, h), widthMm: w, heightMm: h }));
      // La medida del medio: la que más se usa para marcar producto.
      const pick = sizes[Math.min(1, sizes.length - 1)];
      const price = cotizar(pick.widthMm, pick.heightMm);
      if (!price || price <= 0) continue;
      offers.push({
        id: `estandar-${slug}-${pick.widthMm}x${pick.heightMm}`,
        kind: 'estandar',
        title: extra.title,
        reason: extra.reason,
        pitch: extra.description,
        image: STANDARD_ART[slug],
        widthMm: pick.widthMm,
        heightMm: pick.heightMm,
        sizeLabel: pick.label,
        priceArs: price,
        sourceId: null,
        slug,
        collection: 'Estándar',
        mockup: true,
        sizes,
      });
      continue;
    }
    const d = getStandardStampBySlug(slug);
    if (!d || d.sizes.length === 0) continue;
    const size = [...d.sizes].sort(
      (a, b) => Math.abs(Math.max(a.widthCm, a.heightCm) * 10 - refLong) - Math.abs(Math.max(b.widthCm, b.heightCm) * 10 - refLong)
    )[0];
    const w = Math.round(size.widthCm * 10);
    const h = Math.round(size.heightCm * 10);
    const price = cotizar(w, h);
    if (!price || price <= 0) continue;
    offers.push({
      id: `estandar-${slug}-${getSizeLabel(size)}`,
      kind: 'estandar',
      title: d.title,
      reason: 'Sello patrio, listo para marcar',
      pitch: d.description,
      // La foto marcada en cuero se lee mejor en la miniatura que el sello solo.
      image: d.hoverImage || d.image,
      widthMm: w,
      heightMm: h,
      sizeLabel: sizeText(w, h),
      priceArs: price,
      sourceId: null,
      slug,
      collection: COLLECTION_LABELS[d.collection] || d.collection,
      mockup: Boolean(STANDARD_ART[slug]),
      sizes: d.sizes.map((z) => ({
        label: sizeText(Math.round(z.widthCm * 10), Math.round(z.heightCm * 10)),
        widthMm: Math.round(z.widthCm * 10),
        heightMm: Math.round(z.heightCm * 10),
      })),
    });
  }

  return offers;
}
