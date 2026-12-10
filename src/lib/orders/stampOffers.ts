/**
 * "Sumar otro sello" en la página del pedido: sellos para sumar con un clic, con precio.
 * Hoy salen de lo que sabemos del pedido:
 *  - Su mismo logo en otra medida: si el sello es grande (4 cm o más de lado largo y la mitad
 *    sigue legible), una versión a la mitad para etiquetas y piezas chicas; si no, una más
 *    grande (6 cm de lado largo o 1,6 veces, hasta 10 cm).
 *  - Sellos patrios listos (Escudo Nacional y Sol de Mayo), en la medida más parecida a la suya.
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

const STANDARD = ['escudo-argentina', 'sol-de-mayo'] as const;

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
  cotizar: ((widthMm: number, heightMm: number) => number | null) | null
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

  // Sellos patrios: en la medida más parecida al sello del cliente (o la M).
  const refLong = src?.stampMm ? Math.max(src.stampMm.width, src.stampMm.height) : 40;
  for (const slug of STANDARD) {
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
