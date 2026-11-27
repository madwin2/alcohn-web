import { getAccessoryMinPrice } from '@/data/accessories';
import { getAbecedarioPrecioDesdeLink } from '@/lib/abecedarioConfigurator';
import { STANDARD_STAMP_PRICE_FROM_ARS } from '@/lib/catalog';

/** Precio público "desde" para sellos personalizados con logo (referencia en web). */
export const CUSTOM_STAMP_PRICE_FROM_ARS = 76000;

export function getCustomStampMinPrice(): number {
  return CUSTOM_STAMP_PRICE_FROM_ARS;
}

export function getStandardStampMinPrice(): number {
  return STANDARD_STAMP_PRICE_FROM_ARS;
}

export function getAccessoryMinPriceFrom(): number {
  return getAccessoryMinPrice();
}

/** Precio "desde" de abecedarios con tarjeta / link (mismo que muestra el configurador). */
export function getAbecedarioMinPrice(): number {
  return getAbecedarioPrecioDesdeLink();
}
