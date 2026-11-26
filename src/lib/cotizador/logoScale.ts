/**
 * Tamaños posibles de un logo manteniendo su proporción, para la barra de medida de la ficha:
 * el lado largo va de 0,1 en 0,1 cm, desde lo mínimo que se puede grabar hasta 15 × 6 cm.
 * Cada paso lleva el tamaño de catálogo (chico/mediano/grande) en el que cotiza; los que no
 * cotizan como ninguno quedan afuera.
 */

import type { StampSizeCategoryKey } from '@/lib/stampSizeCategories';
import { STAMP_MM_MAX_LONG, STAMP_MM_MAX_SHORT, STAMP_MM_MIN_LONG, STAMP_MM_MIN_SHORT } from './stampSizeLimits';

export type LogoScaleStep = {
  /** Lado largo en cm. */
  long: number;
  /** Ancho × alto del logo en cm (como se ve, no orientado). */
  w: number;
  h: number;
  category: StampSizeCategoryKey;
};

const round1 = (n: number) => Math.round(n * 10) / 10;

export function buildLogoScaleSteps(
  aspect: number,
  categorize: (anchoCm: number, altoCm: number) => StampSizeCategoryKey | null
): LogoScaleStep[] {
  if (!Number.isFinite(aspect) || aspect <= 0) return [];
  const ratio = Math.max(aspect, 1 / aspect);
  const landscape = aspect >= 1;
  const minLong = Math.max(STAMP_MM_MIN_LONG / 10, (STAMP_MM_MIN_SHORT / 10) * ratio);
  const steps: LogoScaleStep[] = [];
  for (let long = Math.ceil(minLong * 10 - 1e-6) / 10; long <= STAMP_MM_MAX_LONG / 10 + 1e-9; long = round1(long + 0.1)) {
    const short = round1(long / ratio);
    if (short > STAMP_MM_MAX_SHORT / 10 + 1e-9) break;
    const category = categorize(long, short);
    if (!category) continue;
    steps.push({ long, w: landscape ? long : short, h: landscape ? short : long, category });
  }
  return steps;
}
