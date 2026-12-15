import type { Metadata } from 'next';
import type { MarketCode } from '@/lib/markets/types';
import { getMarketConfig } from '@/lib/markets/config';
import { alternateLanguages, marketAbsoluteUrl } from '@/lib/markets/seo';
import { hasInternationalEquivalent } from '@/lib/markets/catalog';
import { convertPublicArsToMarketPrice } from '@/lib/markets/pricing';

export const SITE_URL = 'https://www.alcohnsellos.com';
export const SITE_NAME = 'Alcohn';
export const DEFAULT_OG_IMAGE = '/og-default.jpg';
export const SITE_LOGO = '/logo-alcohn.png';

/**
 * Foto de producto para la miniatura del resultado de Google (1:1, 4:3 y 16:9).
 * Google recorta la og:image horizontal a cuadrado; con estas versiones no necesita recortar.
 * La og:image (placa con texto) queda para links compartidos en redes.
 */
export const SEARCH_THUMBNAIL_IMAGES = [
  '/images/sello/miniatura-google-1x1.jpg',
  '/images/sello/miniatura-google-4x3.jpg',
  '/images/sello/miniatura-google-16x9.jpg',
] as const;

/** Title y description por defecto (home + layout fallback). */
export const SITE_DEFAULT_TITLE =
  'Sellos de bronce personalizados con tu logo | Alcohn';
export const SITE_DEFAULT_DESCRIPTION =
  'Sellos de bronce personalizados con tu logo para marcar cuero, madera, alimentos y lacre. Mirá la muestra antes de pagar. Listos en 72 hs hábiles, envío a todo el país.';

type PageMetadataOptions = {
  title: string;
  description: string;
  path: string;
  image?: string;
  robots?: Metadata['robots'];
  market?: MarketCode;
};

/** Metadata on-page consistente (title, description, canonical, OG, Twitter). */
export function createPageMetadata({
  title,
  description,
  path,
  image = DEFAULT_OG_IMAGE,
  robots,
  market,
}: PageMetadataOptions): Metadata {
  const canonicalPath = market ? marketAbsoluteUrl(market, path) : path;
  // Las páginas AR con versión internacional también declaran hreflang (ida y vuelta).
  const withAlternates = Boolean(market) || hasInternationalEquivalent(path);
  const ogImages =
    image === DEFAULT_OG_IMAGE
      ? [
          {
            url: image,
            width: 1200,
            height: 630,
            alt: title,
          },
        ]
      : [image];

  return {
    title,
    description,
    ...(robots ? { robots } : {}),
    alternates: {
      canonical: canonicalPath,
      ...(withAlternates ? { languages: alternateLanguages(path) } : {}),
    },
    openGraph: {
      type: 'website',
      locale: market ? getMarketConfig(market).locale.replace('-', '_') : 'es_AR',
      url: canonicalPath,
      siteName: SITE_NAME,
      title,
      description,
      images: ogImages,
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [image],
    },
  };
}

export function absoluteUrl(path: string) {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${SITE_URL}${encodeURI(normalized)}`;
}

/** Políticas enlazadas en schema de ofertas (Merchant Listings / Product). */
export const MERCHANT_SHIPPING_POLICY_URL = `${SITE_URL}/politica-envios`;
export const MERCHANT_RETURN_POLICY_URL = `${SITE_URL}/politica-devoluciones`;

function buildOfferShippingDetails() {
  return {
    '@type': 'OfferShippingDetails',
    shippingDestination: {
      '@type': 'DefinedRegion',
      addressCountry: 'AR',
    },
    deliveryTime: {
      '@type': 'ShippingDeliveryTime',
      handlingTime: {
        '@type': 'QuantitativeValue',
        minValue: 3,
        maxValue: 5,
        unitCode: 'DAY',
      },
      transitTime: {
        '@type': 'QuantitativeValue',
        minValue: 3,
        maxValue: 10,
        unitCode: 'DAY',
      },
    },
  };
}

function buildMerchantReturnPolicy() {
  return {
    '@type': 'MerchantReturnPolicy',
    applicableCountry: 'AR',
    returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow',
    merchantReturnDays: 10,
    returnMethod: 'https://schema.org/ReturnByMail',
    returnFees: 'https://schema.org/ReturnShippingFees',
    url: MERCHANT_RETURN_POLICY_URL,
  };
}

export type BreadcrumbItem = {
  name: string;
  path: string;
};

export function buildBreadcrumbJsonLd(items: BreadcrumbItem[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      item: absoluteUrl(item.path),
    })),
  };
}

export type FaqItem = {
  question: string;
  answer: string;
};

export function buildFaqJsonLd(faqs: FaqItem[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((faq) => ({
      '@type': 'Question',
      name: faq.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: faq.answer,
      },
    })),
  };
}

export const ORGANIZATION_ID = `${SITE_URL}#organization`;
export const LOCAL_BUSINESS_ID = `${SITE_URL}#localbusiness`;

export const SITE_SOCIAL = {
  instagram: 'https://www.instagram.com/alcohn.cnc/',
} as const;

/** Datos de contacto visibles en footer, páginas legales y schema. */
export const SITE_CONTACT = {
  email: 'alcohn.cnc@gmail.com',
  phoneDisplay: '+54 9 223 620-9554',
  phoneTel: '+5492236209554',
  whatsappUrl: 'https://wa.me/5492236209554',
  streetAddress: 'Alberti y Martín Miguel de Güemes',
  postalCode: '7600',
  addressLocality: 'Mar del Plata',
  addressRegion: 'Provincia de Buenos Aires',
  addressCountry: 'Argentina',
  addressSingleLine:
    'Alberti y Martín Miguel de Güemes, CP 7600, Mar del Plata, Provincia de Buenos Aires, Argentina',
} as const;

const organizationNode = {
  '@type': 'Organization',
  '@id': ORGANIZATION_ID,
  name: SITE_NAME,
  url: SITE_URL,
  logo: {
    '@type': 'ImageObject',
    url: absoluteUrl(SITE_LOGO),
  },
  image: SEARCH_THUMBNAIL_IMAGES.map((src) => absoluteUrl(src)),
  description:
    'Sellos de bronce de alta precisión fabricados en CNC para cuero, madera, alimentos y packaging. Garantía de por vida: si el sello tiene un problema o el correo lo pierde, Alcohn lo fabrica de nuevo y lo envía.',
  sameAs: [SITE_SOCIAL.instagram],
  contactPoint: [
    {
      '@type': 'ContactPoint',
      contactType: 'customer support',
      telephone: SITE_CONTACT.phoneTel,
      email: SITE_CONTACT.email,
      areaServed: 'AR',
      availableLanguage: ['es'],
    },
  ],
};

const localBusinessNode = {
  '@type': 'LocalBusiness',
  '@id': LOCAL_BUSINESS_ID,
  name: SITE_NAME,
  url: SITE_URL,
  image: SEARCH_THUMBNAIL_IMAGES.map((src) => absoluteUrl(src)),
  telephone: SITE_CONTACT.phoneTel,
  priceRange: '$$',
  openingHoursSpecification: [
    {
      '@type': 'OpeningHoursSpecification',
      dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
      opens: '09:00',
      closes: '16:00',
    },
  ],
  address: {
    '@type': 'PostalAddress',
    streetAddress: SITE_CONTACT.streetAddress,
    postalCode: SITE_CONTACT.postalCode,
    addressLocality: SITE_CONTACT.addressLocality,
    addressRegion: SITE_CONTACT.addressRegion,
    addressCountry: 'AR',
  },
  geo: {
    '@type': 'GeoCoordinates',
    latitude: -38.0055,
    longitude: -57.5426,
  },
  areaServed: [
    { '@type': 'City', name: 'Mar del Plata' },
    { '@type': 'Country', name: 'Argentina' },
  ],
  parentOrganization: { '@id': ORGANIZATION_ID },
};

/** Organization + LocalBusiness en todas las páginas (layout raíz). */
export function buildGlobalSchemaGraph() {
  return {
    '@context': 'https://schema.org',
    '@graph': [organizationNode, localBusinessNode],
  };
};

/** WebPage de la home con su imagen principal (candidata a miniatura en Google). */
export function buildHomeWebPageJsonLd({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    '@id': `${SITE_URL}/#webpage`,
    url: `${SITE_URL}/`,
    name: title,
    description,
    inLanguage: 'es-AR',
    publisher: { '@id': ORGANIZATION_ID },
    primaryImageOfPage: {
      '@type': 'ImageObject',
      url: absoluteUrl(SEARCH_THUMBNAIL_IMAGES[0]),
      width: 1200,
      height: 1200,
      caption: 'Sello de bronce personalizado con tu logo',
    },
    image: SEARCH_THUMBNAIL_IMAGES.map((src) => absoluteUrl(src)),
  };
}

/** @deprecated Usar buildGlobalSchemaGraph — se mantiene por compatibilidad puntual. */
export const organizationJsonLd = {
  '@context': 'https://schema.org',
  ...organizationNode,
};

/** @deprecated Usar buildGlobalSchemaGraph — se mantiene por compatibilidad puntual. */
export const localBusinessJsonLd = {
  '@context': 'https://schema.org',
  ...localBusinessNode,
};

export type ProductJsonLdInput = {
  name: string;
  description: string;
  path: string;
  image: string | string[];
  sku?: string;
  category?: string;
  price?: number;
  /** Rango de precios públicos ARS (ej. abecedarios: varios juegos y tamaños). Reemplaza a `price`. */
  priceRange?: { low: number; high: number; offerCount: number };
  market?: MarketCode;
  additionalProperty?: Array<{ name: string; value: string }>;
  aggregateRating?: { ratingValue: number; reviewCount: number };
  reviews?: Array<{
    author: string;
    ratingValue: number;
    reviewBody: string;
    datePublished?: string;
  }>;
};

function buildInternationalOfferShippingDetails(countryIso2: string) {
  return {
    '@type': 'OfferShippingDetails',
    shippingDestination: {
      '@type': 'DefinedRegion',
      addressCountry: countryIso2,
    },
    deliveryTime: {
      '@type': 'ShippingDeliveryTime',
      handlingTime: {
        '@type': 'QuantitativeValue',
        minValue: 3,
        maxValue: 5,
        unitCode: 'DAY',
      },
      transitTime: {
        '@type': 'QuantitativeValue',
        minValue: 5,
        maxValue: 15,
        unitCode: 'DAY',
      },
    },
  };
}

export function buildProductJsonLd(input: ProductJsonLdInput) {
  const market = input.market ?? 'ar';
  const marketConfig = getMarketConfig(market);
  const productPath = market !== 'ar' ? marketAbsoluteUrl(market, input.path) : absoluteUrl(input.path);
  const images = (Array.isArray(input.image) ? input.image : [input.image]).map((src) =>
    src.startsWith('http') ? src : absoluteUrl(src)
  );

  const product: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: input.name,
    description: input.description,
    image: images,
    url: productPath,
    brand: {
      '@type': 'Brand',
      name: SITE_NAME,
    },
  };

  if (input.sku) product.sku = input.sku;
  if (input.category) product.category = input.category;

  if (input.additionalProperty?.length) {
    product.additionalProperty = input.additionalProperty.map((prop) => ({
      '@type': 'PropertyValue',
      name: prop.name,
      value: prop.value,
    }));
  }

  if (input.aggregateRating) {
    product.aggregateRating = {
      '@type': 'AggregateRating',
      ratingValue: input.aggregateRating.ratingValue,
      reviewCount: input.aggregateRating.reviewCount,
      bestRating: 5,
      worstRating: 1,
    };
  }

  if (input.reviews?.length) {
    product.review = input.reviews.map((review) => ({
      '@type': 'Review',
      author: {
        '@type': 'Person',
        name: review.author,
      },
      reviewRating: {
        '@type': 'Rating',
        ratingValue: review.ratingValue,
        bestRating: 5,
        worstRating: 1,
      },
      reviewBody: review.reviewBody,
      ...(review.datePublished ? { datePublished: review.datePublished } : {}),
    }));
  }

  if (input.priceRange) {
    const toMarket = (ars: number) =>
      market === 'ar' ? Math.round(ars) : convertPublicArsToMarketPrice(ars, market);

    product.offers = {
      '@type': 'AggregateOffer',
      priceCurrency: marketConfig.currency,
      lowPrice: toMarket(input.priceRange.low),
      highPrice: toMarket(input.priceRange.high),
      offerCount: input.priceRange.offerCount,
      availability: 'https://schema.org/InStock',
      url: productPath,
      seller: { '@id': ORGANIZATION_ID },
    };
  } else if (input.price != null) {
    const offerPrice =
      market === 'ar' ? input.price : convertPublicArsToMarketPrice(input.price, market);

    product.offers = {
      '@type': 'Offer',
      priceCurrency: marketConfig.currency,
      price: offerPrice,
      availability: 'https://schema.org/InStock',
      url: productPath,
      seller: { '@id': ORGANIZATION_ID },
      shippingDetails:
        market === 'ar'
          ? buildOfferShippingDetails()
          : buildInternationalOfferShippingDetails(marketConfig.countryIso2),
      hasMerchantReturnPolicy: buildMerchantReturnPolicy(),
    };
  }

  return product;
}

export type ReviewJsonLdInput = {
  authorName: string;
  reviewBody: string;
};

/** Reseñas visibles en /casos-reales (origen Google Business Profile). */
export function buildGoogleReviewsSchemaGraph(reviews: ReviewJsonLdInput[]) {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      { ...localBusinessNode },
      ...reviews.map((review, index) => ({
        '@type': 'Review',
        '@id': `${SITE_URL}/casos-reales#review-${index + 1}`,
        itemReviewed: { '@id': LOCAL_BUSINESS_ID },
        author: {
          '@type': 'Person',
          name: review.authorName,
        },
        reviewBody: review.reviewBody,
        publisher: {
          '@type': 'Organization',
          name: 'Google',
        },
      })),
    ],
  };
}
