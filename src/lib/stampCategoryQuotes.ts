import type { StampSizeCategoryKey } from '@/lib/stampSizeCategories';

export type Measure = { ancho: number; largo: number };

export type CategoryQuote = {
  key: StampSizeCategoryKey;
  price: number;
  transferPrice: number;
  measures: Measure[];
};

/**
 * Respaldo si el cotizador no responde (sin red / Supabase caído). Mismos valores que el
 * catálogo al 10/11/2026; el checkout igual re-cotiza en el servidor antes de cobrar.
 * Vive fuera de los componentes cliente para poder usarse también en el servidor.
 */
export const FALLBACK_QUOTES: Record<StampSizeCategoryKey, CategoryQuote> = {
  chico: { key: 'chico', transferPrice: 76000, price: 87400, measures: [{ ancho: 3, largo: 2 }, { ancho: 2.5, largo: 2.5 }, { ancho: 4, largo: 2 }, { ancho: 8, largo: 1 }] },
  mediano: { key: 'mediano', transferPrice: 91500, price: 105225, measures: [{ ancho: 3, largo: 3 }, { ancho: 5, largo: 3 }, { ancho: 4, largo: 4 }, { ancho: 5, largo: 4 }] },
  grande: { key: 'grande', transferPrice: 113000, price: 129950, measures: [{ ancho: 6, largo: 4 }, { ancho: 7, largo: 4 }, { ancho: 8, largo: 3 }, { ancho: 8, largo: 4 }] },
};
