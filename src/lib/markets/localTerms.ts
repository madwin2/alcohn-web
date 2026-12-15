import { materialInSentence, type StampUseCase } from '@/data/stampUseCases';
import type { MarketCode } from './types';

/**
 * Terminología local en títulos y textos clave. En Chile se busca "cuño de bronce", no
 * "sello": las landings de /cl/ ponen "cuño" adelante y mantienen "sello" para no perder
 * esas búsquedas. El resto del texto sigue diciendo "sello", que también se usa allá.
 */
function materialLabel(material: string): string {
  // "Cuero y PU" -> "cuero y PU"; "Madera" -> "madera"
  return materialInSentence(material);
}

function usesCuno(market: MarketCode): boolean {
  return market === 'cl';
}

/** Título SEO de la landing de uso (antes de `marketSeoTitle`). */
export function localUseCaseSeoTitle(useCase: StampUseCase, market: MarketCode): string {
  if (!usesCuno(market)) return useCase.seoTitle;
  // Corto (~55–60 caracteres) para que Google no lo corte; "sello" queda en la descripción y el texto.
  return `Cuño de bronce para ${materialLabel(useCase.material)} | Envío DHL a Chile | Alcohn`;
}

/**
 * Texto visible bajo el H1. En Chile se busca también "timbre" (La Timbrería, timbre.cl,
 * "timbre para cuero"): se nombra una vez, en una frase natural.
 */
export function localUseCaseDescription(text: string, market: MarketCode): string {
  if (!usesCuno(market)) return text;
  const base = text.trim().replace(/\.?$/, '.');
  return `${base} En Chile también se le dice cuño o timbre de bronce.`;
}

/** Descripción SEO de la landing de uso (antes de `marketSeoDescription`). */
export function localUseCaseSeoDescription(useCase: StampUseCase, market: MarketCode): string {
  const base = useCase.seoDescription ?? useCase.description;
  if (!usesCuno(market)) return base;
  const firstStop = base.indexOf('. ');
  const rest = firstStop === -1 ? '' : ` ${base.slice(firstStop + 2)}`;
  return `Cuño o timbre (sello) de bronce para ${materialLabel(useCase.material)}, personalizado con tu logo.${rest}`;
}

/** Título visible (H1) de la landing de uso. */
export function localUseCaseHeading(useCase: StampUseCase, market: MarketCode): string {
  if (!usesCuno(market)) return useCase.title;
  return `Cuños de bronce para ${materialLabel(useCase.material)}`;
}

/** Nombre del producto en los datos estructurados. */
export function localUseCaseProductName(useCase: StampUseCase, market: MarketCode): string {
  if (!usesCuno(market)) return `Sello de bronce para ${useCase.material}`;
  return `Cuño de bronce para ${materialLabel(useCase.material)}`;
}

/** Título SEO del catálogo /productos. */
export function localProductsSeoTitle(baseTitle: string, market: MarketCode): string {
  if (!usesCuno(market)) return baseTitle;
  return 'Cuños de bronce personalizados (sellos) | Cuero, madera y packaging | Alcohn';
}
