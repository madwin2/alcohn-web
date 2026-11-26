/**
 * Feeds de Google Merchant Center (TSV).
 *
 * Los usa la ruta pública /feeds/google-merchant-products[-cl|-pe|-co|-mx].tsv
 * (Merchant Center la descarga una vez por día) y los scripts `npm run feed:merchant*`.
 */
import { getAccessoryBySlug, getAccessoryLinkPrice } from '@/data/accessories';
import { products } from '@/data/products';
import { standardStampDesigns } from '@/data/standardStamps';
import { getStampPriceFrom, stampUseCases } from '@/data/stampUseCases';
import { STANDARD_STAMP_PRICE_FROM_ARS } from '@/lib/catalog';
import {
  isAccessoryAvailableInMarket,
  isProductSlugAvailableInMarket,
  isStampUseCaseAvailableInMarket,
} from '@/lib/markets/catalog';
import { INTERNATIONAL_MARKETS, getMarketConfig } from '@/lib/markets/config';
import { marketPath } from '@/lib/markets/paths';
import { convertPublicArsToMarketPrice } from '@/lib/markets/pricing';
import { marketProductDescription } from '@/lib/markets/seo';
import type { InternationalMarketCode } from '@/lib/markets/types';
import { CUSTOM_STAMP_PRICE_FROM_ARS } from '@/lib/pricing';

const SITE_URL = 'https://www.alcohnsellos.com';
const BRAND = 'Alcohn';
const GOOGLE_CATEGORY = 'Herramientas y ferretería > Herramientas > Sellos y punzones';

/**
 * Escudos de clubes y AFA: son marcas registradas. Se venden en la web, pero no van
 * a Shopping para no arriesgar rechazos por propiedad intelectual en toda la cuenta.
 */
const EXCLUDED_STANDARD_COLLECTIONS = new Set(['futbol']);

const HEADERS = [
  'id',
  'title',
  'description',
  'link',
  'image_link',
  'availability',
  'price',
  'brand',
  'condition',
  'google_product_category',
  'identifier_exists',
];

type FeedRow = {
  id: string;
  title: string;
  description: string;
  link: string;
  image: string;
  /** Precio ARS que muestra la página de destino. */
  priceArs: number;
};

function absoluteUrl(relativePath: string) {
  const normalized = relativePath.startsWith('/') ? relativePath : `/${relativePath}`;
  return `${SITE_URL}${encodeURI(normalized)}`;
}

function formatPrice(amount: number, currency: string) {
  return `${Number(amount).toFixed(2)} ${currency}`;
}

function escapeTsv(value: string | number) {
  const s = String(value).replace(/\r?\n/g, ' ').replace(/\t/g, ' ').trim();
  if (/["\t\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function toTsv(lines: string[][]) {
  return `${[HEADERS, ...lines].map((cells) => cells.map(escapeTsv).join('\t')).join('\n')}\n`;
}

function productPriceFrom(slug: string): number {
  const product = products.find((p) => p.slug === slug);
  if (!product) throw new Error(`Producto no encontrado: ${slug}`);
  return typeof product.price === 'number' ? product.price : product.price.desde;
}

// ---------------------------------------------------------------------------
// Argentina
// ---------------------------------------------------------------------------

// Cada fila apunta a una página que existe (sin redirecciones) y usa el mismo precio
// que esa página muestra: Google Merchant rechaza productos si no coinciden.
function argentinaStaticRows(): FeedRow[] {
  const custom = CUSTOM_STAMP_PRICE_FROM_ARS;
  return [
    {
      id: 'prod-abecedario-completo',
      title: 'Abecedario de bronce completo A-Z y 0-9 | Alcohn',
      description:
        'Letras y números de bronce individuales para componer textos en cuero y madera. Incluye caja organizadora. Fabricación CNC.',
      link: '/abecedarios',
      image: '/images/abecedario/abecedario.webp',
      priceArs: productPriceFrom('abecedario-bronce-completo'),
    },
    {
      id: 'prod-abecedario-numeros',
      title: 'Abecedario de números en bronce 0-9 | Alcohn',
      description:
        'Números de bronce 0-9 para fechas y códigos en cuero y madera. Cada número es un sello independiente. Envío nacional.',
      link: '/abecedarios',
      image: '/images/abecedario/abecedario.webp',
      priceArs: productPriceFrom('abecedario-bronce-numeros'),
    },
    {
      id: 'sello-para-madera',
      title: 'Sello de bronce para madera personalizado | Carpintería CNC',
      description:
        'Sello de bronce para madera con tu logo. Marcá tablas, cajas y piezas de autor. Fabricación CNC Alcohn, envío Argentina.',
      link: '/sellos/para-madera',
      image: '/images/carousel/madera.webp',
      priceArs: custom,
    },
    {
      id: 'sello-para-cuero',
      title: 'Sello de bronce para cuero | Marroquinería profesional',
      description:
        'Sello de bronce para cuero genuino y sintético. Ideal para marroquinería, billeteras y talleres. Logo personalizado, CNC.',
      link: '/sellos/para-cuero',
      image: '/images/carousel/cuero.webp',
      priceArs: custom,
    },
    {
      id: 'sello-para-ceramica',
      title: 'Sello de bronce para cerámica personalizado',
      description:
        'Marcá cerámica en crudo con sello de bronce CNC. Diseño personalizado, marcas limpias después del horneado.',
      link: '/sellos/para-ceramica',
      image: '/images/carousel/ceramica.webp',
      priceArs: custom,
    },
    {
      id: 'sello-para-jabon',
      title: 'Sello de bronce para jabón artesanal',
      description:
        'Sello de bronce para jabonería artesanal y cosmética sólida. Tu logo en cada pieza. Fabricación en Argentina.',
      link: '/sellos/para-jabon',
      image: '/images/carousel/jabon.webp',
      priceArs: custom,
    },
    {
      id: 'sello-para-packaging',
      title: 'Sello de bronce para packaging y cartón',
      description:
        'Sello de bronce para marcar packaging, cartón y productos de papel. Refuerza tu marca en cada unidad.',
      link: '/sellos/para-packaging',
      image: '/images/clientes/cliente-monk-02.webp',
      priceArs: custom,
    },
    {
      id: 'sello-para-lacre',
      title: 'Sello de bronce para lacre personalizado',
      description:
        'Sello de bronce para lacre en sobres, invitaciones y cierres premium. Diseño elegante, fabricación CNC.',
      link: '/sellos/para-lacre',
      image: '/images/carousel/lacre.webp',
      priceArs: custom,
    },
    {
      id: 'sello-para-hielo',
      title: 'Sello para hielo y coctelería | Bronce CNC',
      description:
        'Sello de bronce para marcar hielo y cocteles. Ideal para bares y eventos. Diseño personalizado Alcohn.',
      link: '/sellos/para-hielo',
      image: '/images/carousel/hielo.webp',
      priceArs: custom,
    },
    {
      id: 'sello-para-pan',
      title: 'Sello para pan y hamburguesa personalizado | Bronce',
      description:
        'Sello de bronce para pan de hamburguesa, masas y gastronomía. Marcá con tu logo antes de hornear.',
      link: '/sellos/para-pan',
      image: '/images/carousel/pan.webp',
      priceArs: custom,
    },
    {
      id: 'sello-para-fruta',
      title: 'Sello para fruta y decoración de cocktails',
      description:
        'Sello de bronce para fruta y coctelería. Decoración y branding en barra. Fabricación CNC Argentina.',
      link: '/sellos/para-fruta',
      image: '/images/carousel/fruta.webp',
      priceArs: custom,
    },
  ];
}

function argentinaStandardStampRows(): FeedRow[] {
  return standardStampDesigns
    .filter((design) => !EXCLUDED_STANDARD_COLLECTIONS.has(design.collection))
    .map((design) => ({
      id: `estandar-${design.slug}`,
      title: `Sello estándar ${design.title} en bronce | Alcohn`,
      description:
        design.description ||
        `Sello de bronce con diseño ${design.title}. Elegí medida, personalizá y comprá online con envío a todo Argentina.`,
      link: `/sellos/estandar/${design.slug}`,
      image: design.image,
      priceArs: STANDARD_STAMP_PRICE_FROM_ARS,
    }));
}

export function argentinaFeedRowCount() {
  return argentinaStaticRows().length + argentinaStandardStampRows().length;
}

export function buildArgentinaMerchantFeed(): string {
  const rows = [...argentinaStaticRows(), ...argentinaStandardStampRows()];
  return toTsv(
    rows.map((row) => [
      row.id,
      row.title.slice(0, 150),
      row.description.slice(0, 5000),
      absoluteUrl(row.link),
      absoluteUrl(row.image),
      'in_stock',
      formatPrice(row.priceArs, 'ARS'),
      BRAND,
      'new',
      GOOGLE_CATEGORY,
      'no',
    ])
  );
}

// ---------------------------------------------------------------------------
// LatAm (CL, PE, CO, MX)
// ---------------------------------------------------------------------------

function internationalRows(): FeedRow[] {
  const rows: FeedRow[] = [];

  for (const useCase of stampUseCases) {
    if (!isStampUseCaseAvailableInMarket(useCase.slug, 'cl')) continue;
    rows.push({
      id: `sello-${useCase.slug}`,
      title: useCase.seoTitle,
      description: useCase.seoDescription ?? useCase.description,
      link: `/sellos/${useCase.slug}`,
      image: useCase.heroImage,
      priceArs: getStampPriceFrom(useCase.buyMaterial),
    });
  }

  // Los sellos personalizados ya están cubiertos por /sellos/para-*; /{market}/productos/{slug}
  // no existe. Solo se publican los abecedarios, que tienen página propia.
  for (const product of products) {
    if (!isProductSlugAvailableInMarket(product.slug, 'cl')) continue;
    if (product.category !== 'abecedario') continue;
    rows.push({
      id: `prod-${product.slug}`,
      title: product.seoTitle,
      description: product.seoDescription,
      link: '/abecedarios',
      image: product.images.default,
      priceArs: typeof product.price === 'number' ? product.price : product.price.desde,
    });
  }

  const mango = getAccessoryBySlug('mango-de-golpe');
  if (mango && isAccessoryAvailableInMarket('mango-de-golpe', 'cl')) {
    rows.push({
      id: 'accesorio-mango-de-golpe',
      title: mango.seoTitle ?? mango.title,
      description: mango.seoDescription ?? mango.description,
      link: '/accesorios/mango-de-golpe',
      image: mango.image,
      priceArs: mango.variants?.[0]?.linkPrice ?? getAccessoryLinkPrice(mango),
    });
  }

  return rows;
}

export function internationalFeedRowCount() {
  return internationalRows().length;
}

export function buildMarketMerchantFeed(market: InternationalMarketCode): string {
  const config = getMarketConfig(market);
  return toTsv(
    internationalRows().map((row) => [
      `${market}-${row.id}`,
      row.title.replace(/Alcohn Argentina/g, 'Alcohn').slice(0, 150),
      marketProductDescription(row.description, market).slice(0, 5000),
      absoluteUrl(marketPath(market, row.link)),
      absoluteUrl(row.image),
      'in_stock',
      // Misma conversión que PriceFrom y el JSON-LD de la página de destino.
      formatPrice(convertPublicArsToMarketPrice(row.priceArs, market), config.currency),
      BRAND,
      'new',
      GOOGLE_CATEGORY,
      'no',
    ])
  );
}

/** Nombre de archivo público → contenido del feed. */
export function buildMerchantFeedByFileName(fileName: string): string | null {
  if (fileName === 'google-merchant-products.tsv') return buildArgentinaMerchantFeed();
  for (const market of INTERNATIONAL_MARKETS) {
    if (fileName === `google-merchant-products-${market}.tsv`) {
      return buildMarketMerchantFeed(market);
    }
  }
  return null;
}
