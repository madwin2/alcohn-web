import {
  ABECEDARIO_FONTS,
  ABECEDARIO_PROFUNDIDAD_MM,
  ABECEDARIO_SOPORTE_UTIL_MM,
  ABECEDARIO_TAMANOS_MM,
  getAbecedarioJuegos,
  getAbecedarioPrecioDesdeLink,
  getAbecedarioPrecioMaximoLink,
} from '@/lib/abecedarioConfigurator';
import type { MarketCode } from '@/lib/markets/types';
import { buildProductJsonLd } from '@/lib/seo';

export const ABECEDARIO_TITLE = 'Abecedario de bronce para cuero y madera | Alcohn';

export const ABECEDARIO_DESCRIPTION =
  'Letras y números de bronce para marcar nombres, fechas y códigos en cuero y madera. De 3 a 10 mm, 5 tipografías, con soporte, caja y mango.';

/** Recorte 1200x630 de la foto del abecedario para compartir en redes. */
export const ABECEDARIO_OG_IMAGE = '/images/abecedario/abecedario-de-bronce-og.jpg';

/** Product con rango de precios: del juego más barato al completo de 7 a 10 mm. */
export function buildAbecedarioProductJsonLd(market: MarketCode) {
  const tamanos = `${ABECEDARIO_TAMANOS_MM[0]} a ${ABECEDARIO_TAMANOS_MM[ABECEDARIO_TAMANOS_MM.length - 1]} mm`;

  return buildProductJsonLd({
    name: 'Abecedario de bronce para cuero y madera',
    description:
      'Letras y números de bronce para marcar nombres, fechas, códigos e iniciales en cuero y madera con calor o presión. Se arma el texto en un soporte y se marca de una vez.',
    path: '/abecedarios',
    image: ['/images/abecedario/abecedario.webp', ABECEDARIO_OG_IMAGE],
    sku: 'abecedario-bronce',
    category: 'Abecedarios de bronce',
    market,
    priceRange: {
      low: getAbecedarioPrecioDesdeLink(),
      high: getAbecedarioPrecioMaximoLink(),
      offerCount: getAbecedarioJuegos().length * 2,
    },
    additionalProperty: [
      { name: 'Material', value: 'Bronce' },
      { name: 'Proceso', value: 'Mecanizado CNC' },
      { name: 'Alto de letra', value: tamanos },
      { name: 'Profundidad de grabado', value: `${ABECEDARIO_PROFUNDIDAD_MM} mm` },
      { name: 'Largo útil del soporte', value: `${ABECEDARIO_SOPORTE_UTIL_MM / 10} cm` },
      { name: 'Tipografías', value: ABECEDARIO_FONTS.map((font) => font.label).join(', ') },
      { name: 'Uso', value: 'Cuero, madera, cerámica y packaging' },
    ],
  });
}
