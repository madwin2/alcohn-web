import type { CSSProperties } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import MobileCarousel from '@/components/MobileCarousel';
import { PERSONALIZED_STAMP_INCLUSIONS } from '@/components/PurchaseInclusions';
import FitToViewportPanel from '@/components/sellos/FitToViewportPanel';
import ProductMedia from '@/components/sellos/ProductMedia';
import ProductInfoSections, { type ProductInfoSection } from '@/components/sellos/ProductInfoSections';
import { KitInclusionsPanel, UsageGuidePanel } from '@/components/sellos/ProductInfoVisuals';
import ProductPurchasePanel from '@/components/sellos/ProductPurchasePanel';
import { ProductPurchaseProvider, PurchaseSheetHost } from '@/components/sellos/productPurchaseContext';
import { GOOGLE_REVIEWS, formatGoogleRating } from '@/data/googleReviews';
import { getStampDepthSpec } from '@/data/stampDepth';
import {
  getStampPriceFrom,
  materialInSentence,
  stampUseCases,
  type StampUseCase,
} from '@/data/stampUseCases';
import { getStampUsageGuideBySlug } from '@/data/stampUsageGuides';
import { INSTALLMENTS_WITHOUT_INTEREST, TRANSFER_DISCOUNT_PERCENT } from '@/lib/installments';
import { FREE_SHIPPING_MIN_STAMPS } from '@/lib/shipping/freeShipping';
import { getProductCarouselImages } from '@/lib/stampProductCarousel';
import { FALLBACK_QUOTES, type CategoryQuote } from '@/lib/stampCategoryQuotes';
import { STAMP_SIZE_CATEGORIES, formatMeasureCm } from '@/lib/stampSizeCategories';

const formatArs = (value: number) => `$ ${value.toLocaleString('es-AR')}`;

/**
 * Medidas y precios por tamaño, en el HTML del servidor: es lo que responden buscadores e IA
 * cuando alguien pregunta cuánto sale un sello. El precio final igual lo calcula el cotizador.
 */
function SizePriceTable({ quotes }: { quotes: CategoryQuote[] }) {
  return (
    <div className="max-w-xl space-y-6">
      <p>
        El precio depende del tamaño del sello, no del diseño. La medida es la máxima: ajustamos tu logo adentro,
        sin deformarlo.
      </p>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-[13.5px]">
          <caption className="sr-only">Precio del sello de bronce según su tamaño</caption>
          <thead>
            <tr className="border-b border-neutral-300 text-[11px] uppercase tracking-[0.12em] text-neutral-500">
              <th scope="col" className="py-2 pr-3 font-semibold">Tamaño y medidas</th>
              <th scope="col" className="py-2 pr-3 font-semibold">Transferencia</th>
              <th scope="col" className="py-2 font-semibold">Tarjeta</th>
            </tr>
          </thead>
          <tbody>
            {quotes.map((quote) => {
              const category = STAMP_SIZE_CATEGORIES.find((c) => c.key === quote.key);
              return (
                <tr key={quote.key} className="border-b border-neutral-200 align-top">
                  <th scope="row" className="py-3 pr-3 font-semibold text-neutral-950">
                    {category?.label ?? quote.key}
                    {category?.idealFor ? (
                      <span className="mt-0.5 block text-[12px] font-normal leading-snug text-neutral-600">
                        {category.idealFor}
                      </span>
                    ) : null}
                    <span className="mt-1.5 block text-[12px] font-normal leading-snug text-neutral-500 tabular-nums">
                      Medidas: {quote.measures.map((m) => formatMeasureCm(m.ancho, m.largo)).join(' · ')}
                    </span>
                  </th>
                  <td className="whitespace-nowrap py-3 pr-3 font-semibold tabular-nums text-neutral-950">{formatArs(quote.transferPrice)}</td>
                  <td className="whitespace-nowrap py-3 tabular-nums">
                    {formatArs(quote.price)}
                    <span className="block whitespace-normal text-[12px] text-neutral-600">
                      {INSTALLMENTS_WITHOUT_INTEREST} cuotas sin interés
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-[13px] text-neutral-600">
        Precios en pesos argentinos. Pagando por transferencia tenés {TRANSFER_DISCOUNT_PERCENT}% de descuento; envío
        gratis desde {FREE_SHIPPING_MIN_STAMPS} sellos.
      </p>
    </div>
  );
}

/** Usos donde se marcan nombres o fechas variables: enlazan al abecedario desde las FAQ. */
const USE_CASES_WITH_ABECEDARIO_LINK = new Set(['para-cuero', 'para-madera']);

function LeadTimeBadges({ className = '' }: { className?: string }) {
  return (
    <ul className={`flex flex-wrap justify-between gap-x-6 gap-y-1.5 text-[13px] sm:gap-y-2 text-neutral-800 ${className}`}>
      <li className="flex items-center gap-2">
        <svg aria-hidden viewBox="0 0 24 24" className="h-4 w-4 text-[var(--alcohn-bronze-dark)]" fill="none" stroke="currentColor" strokeWidth={1.6}>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3 2" strokeLinecap="round" />
        </svg>
        <span>
          <strong className="font-semibold">Listo en 72 hs</strong> hábiles
        </span>
      </li>
      <li className="flex items-center gap-2">
        <svg aria-hidden viewBox="0 0 24 24" className="h-4 w-4 text-[var(--alcohn-bronze-dark)]" fill="none" stroke="currentColor" strokeWidth={1.6}>
          <path d="M3 7h11v9H3zM14 10h4l3 3v3h-7" strokeLinejoin="round" />
          <circle cx="7" cy="17.5" r="1.5" />
          <circle cx="17" cy="17.5" r="1.5" />
        </svg>
        <span>Envío a todo el país</span>
      </li>
      <li className="flex items-center gap-2">
        <svg aria-hidden viewBox="0 0 24 24" className="h-4 w-4 text-[var(--alcohn-bronze-dark)]" fill="none" stroke="currentColor" strokeWidth={1.6}>
          <path d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6l7-3z" strokeLinejoin="round" />
          <path d="M9 12l2 2 4-4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span>Garantía de por vida</span>
      </li>
      <li>
        <a
          href={GOOGLE_REVIEWS.url}
          target="_blank"
          rel="noopener noreferrer"
          title={`${GOOGLE_REVIEWS.countLabel} reseñas en Google`}
          className="flex items-center gap-2 underline-offset-2 hover:underline"
        >
          <svg aria-hidden viewBox="0 0 24 24" className="h-4 w-4 text-[#e2a33b]" fill="currentColor">
            <path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z" />
          </svg>
          <span>
            <strong className="font-semibold">{formatGoogleRating()}</strong> en Google
          </span>
        </a>
      </li>
    </ul>
  );
}

/**
 * Ficha de producto de un sello personalizado. En desktop: galería a la izquierda (fotos a
 * pantalla completa, una debajo de otra) y a la derecha un panel fijo que entra entero en la
 * pantalla, sin scroll propio. En celular: carrusel arriba y la compra debajo.
 */
export default function StampProductPage({
  useCase,
  sizeQuotes,
}: {
  useCase: StampUseCase;
  /** Precios por tamaño leídos en el servidor; si faltan, se usan los de respaldo. */
  sizeQuotes?: CategoryQuote[];
}) {
  const quotes = sizeQuotes ?? STAMP_SIZE_CATEGORIES.map((cat) => FALLBACK_QUOTES[cat.key]);
  const material = materialInSentence(useCase.material);
  const depthSpec = getStampDepthSpec(useCase.slug);
  const usageGuide = getStampUsageGuideBySlug(useCase.usageGuideSlug ?? useCase.slug);
  const summary = useCase.productSummary ?? useCase.description;
  const relatedUseCases = stampUseCases
    .filter((item) => item.listed !== false && item.slug !== useCase.slug)
    .slice(0, 3);

  const images = [
    ...getProductCarouselImages(useCase).map((img) => ({
      src: img.src,
      alt: `Sello de bronce personalizado para ${material}`,
    })),
    ...useCase.gallery.map((item) => ({ src: item.src, alt: item.alt })),
  ];

  const engravingMm = String(depthSpec.engravingMm).replace('.', ',');
  const specs: Array<{ label: string; value: string }> = [
    { label: 'Material', value: 'Bronce' },
    { label: 'Espesor', value: `${depthSpec.thicknessMm} mm` },
    {
      label: 'Grabado',
      value: depthSpec.contourCut
        ? `${engravingMm} mm + corte de contorno`
        : `${engravingMm} mm + desbaste ${depthSpec.reliefMm} mm`,
    },
    { label: 'Mango', value: 'Madera + varilla inox M6' },
  ];

  const sections: ProductInfoSection[] = [
    {
      id: 'descripcion',
      title: 'Descripción',
      mobileOnly: true,
      content: <p className="max-w-xl">{summary}</p>,
    },
    {
      id: 'incluye',
      title: 'Qué incluye',
      content: <KitInclusionsPanel items={PERSONALIZED_STAMP_INCLUSIONS} />,
    },
    ...(usageGuide ? [{ id: 'guia', title: 'Guía de uso', content: <UsageGuidePanel guide={usageGuide} /> }] : []),
    {
      id: 'faq',
      title: 'Preguntas frecuentes',
      content: (
        <div className="max-w-xl space-y-5">
          {useCase.faqs.map((faq) => (
            <div key={faq.question}>
              <p className="font-semibold text-neutral-900">{faq.question}</p>
              <p className="mt-0.5">{faq.answer}</p>
            </div>
          ))}
          {USE_CASES_WITH_ABECEDARIO_LINK.has(useCase.slug) ? (
            <div>
              <p className="font-semibold text-neutral-900">¿Y si el texto cambia en cada pieza?</p>
              <p className="mt-0.5">
                Para nombres, fechas o códigos distintos en cada pieza conviene un{' '}
                <Link href="/abecedarios" className="font-semibold text-neutral-900 underline underline-offset-4">
                  abecedario de bronce
                </Link>
                : armás el texto en el soporte y lo marcás de una vez.
              </p>
            </div>
          ) : null}
        </div>
      ),
    },
    {
      id: 'envio',
      title: 'Precios y envío',
      content: (
        <div className="space-y-6">
          <SizePriceTable quotes={quotes} />
          <ul className="max-w-xl space-y-2.5">
            <li>Fabricamos tu sello en 72 hs hábiles y lo enviamos a todo el país.</li>
            <li>Si no subiste el logo, nos lo mandás por WhatsApp después de comprar.</li>
          </ul>
        </div>
      ),
    },
    {
      id: 'garantia',
      title: 'Garantía',
      content: (
        <div className="max-w-xl space-y-4">
          <p className="font-semibold text-neutral-900">
            Garantía de por vida: si tu sello tiene un problema, lo rehacemos y te lo enviamos sin costo.
          </p>
          <ul className="space-y-2.5">
            <li>
              <strong className="font-semibold text-neutral-900">Problemas del sello</strong> (fabricación, grabado,
              falla del material o medida distinta a la aprobada): lo rehacemos y lo enviamos sin costo, sin límite de
              tiempo.
            </li>
            <li>
              <strong className="font-semibold text-neutral-900">Golpes, caídas o mal uso:</strong> lo rehacemos igual;
              solo pagás el envío.
            </li>
            <li>
              <strong className="font-semibold text-neutral-900">Cambios de diseño</strong> (por ejemplo, si te
              rechazaron el registro de la marca o hubo un error en un texto): escribinos y evaluamos cada caso.
            </li>
            <li>Para usarla, mandanos fotos del sello y tu número de pedido.</li>
          </ul>
          <Link href="/politica-devoluciones" className="inline-block font-semibold text-neutral-900 underline underline-offset-4">
            Ver política completa
          </Link>
        </div>
      ),
    },
  ];

  return (
    <div className="bg-[#f7f7f5]">
      {/* Chocolate se fabrica como lacre y colmenas como madera: el pedido lleva ese uso. */}
      <ProductPurchaseProvider
        usoSlug={useCase.buyUsoSlug ?? useCase.slug}
        buyMaterial={useCase.buyMaterial}
        materialLabel={material}
        image={images[0].src}
      >
      <section className="xl:grid xl:grid-cols-2">
        {/* Galería (con la muestra del cliente primera, si la pidió) */}
        <ProductMedia images={images} materialLabel={material} />

        {/* Información y compra: fijo y sin scroll propio en desktop */}
        <FitToViewportPanel
          className="xl:sticky xl:top-16 xl:h-[calc(100vh-4rem)] xl:self-start xl:overflow-hidden"
          innerClassName="mx-auto flex max-w-[560px] flex-col px-5 pb-12 pt-4 sm:px-8 sm:pt-8 xl:min-h-full xl:max-w-none xl:px-[clamp(2.5rem,4vw,5rem)] xl:pb-[calc(1.75rem+clamp(1rem,3vh,2.5rem))] xl:pt-[clamp(1.5rem,4.5vh,3.5rem)]"
        >
          <PurchaseSheetHost />
          <ProductInfoSections sections={sections}>
          <header className="ficha-rise">
            <h1 className="ficha-title text-[2.125rem] font-semibold sm:text-[2.5rem] leading-[1.02em] tracking-[-0.03em] text-neutral-950 xl:text-[clamp(2.75rem,6vh,3.75rem)]">
              Sello de bronce para {material}
            </h1>
            <div className="ficha-collapse">
              <div>
                <p className="max-w-[44rem] pt-[clamp(1rem,2.4vh,1.5rem)] text-[14.5px] max-md:hidden leading-relaxed text-neutral-700">
                  {summary}
                </p>
                <LeadTimeBadges className="pt-2.5 md:pt-[clamp(1rem,2.4vh,1.5rem)]" />
              </div>
            </div>
          </header>

          <div style={{ '--i': 1 } as CSSProperties} className="ficha-rise order-2 xl:order-none">
          <div className="ficha-collapse">
          <div>
          <dl className="mt-8 grid grid-cols-2 border-y border-neutral-200 sm:grid-cols-[0.75fr_0.75fr_1.25fr_1.25fr] xl:mt-[clamp(1.5rem,3.4vh,2.5rem)]">
            {specs.map((spec, index) => (
              <div
                key={spec.label}
                className={`min-w-0 py-[clamp(0.75rem,1.8vh,1.1rem)] ${index === 0 ? '' : 'sm:border-l sm:border-neutral-200 sm:pl-5'} ${
                  index % 2 === 1 ? 'border-l border-neutral-200 pl-4' : ''
                } ${index >= 2 ? 'border-t border-neutral-200 sm:border-t-0' : ''}`}
              >
                <dt className="text-[10.5px] uppercase tracking-[0.14em] text-neutral-500">{spec.label}</dt>
                <dd className="mt-1 text-[14px] font-medium leading-snug text-neutral-950">{spec.value}</dd>
              </div>
            ))}
          </dl>
          </div>
          </div>
          </div>

          <div style={{ '--i': 2 } as CSSProperties} className="ficha-rise ficha-buy-area order-1 mt-3 sm:mt-7 xl:order-none xl:mt-0 xl:flex xl:flex-col xl:justify-end">
            <ProductPurchasePanel />
          </div>

          </ProductInfoSections>
        </FitToViewportPanel>
      </section>
      </ProductPurchaseProvider>

      {relatedUseCases.length > 0 ? (
        <section className="border-t border-neutral-200 py-16 md:py-24" data-sticky-cta-end>
          <div className="container mx-auto max-w-7xl px-4 md:px-8">
            <p className="craft-label mb-4">Otros usos</p>
            <h2 className="mb-8 text-3xl font-semibold tracking-tight text-neutral-950 md:mb-10 md:text-4xl">
              También puede servirte.
            </h2>
            <MobileCarousel rowClassName="md:grid md:grid-cols-3" hint="Deslizá usos relacionados">
              {relatedUseCases.map((item) => (
                <Link key={item.slug} href={`/sellos/${item.slug}`} className="mobile-snap-card material-card group block p-3 md:min-w-0">
                  <div className="material-frame relative aspect-[4/3] overflow-hidden">
                    <Image
                      src={item.heroImage}
                      alt={item.heroAlt}
                      fill
                      className="object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                      sizes="(max-width: 768px) 100vw, 33vw"
                    />
                  </div>
                  <div className="p-3">
                    <p className="craft-label mb-2">{item.material}</p>
                    <h3 className="text-lg font-semibold leading-snug text-neutral-950">{item.title}</h3>
                    <p className="mt-2 text-xs font-semibold text-neutral-600">
                      Desde ${getStampPriceFrom(item.buyMaterial).toLocaleString('es-AR')}
                    </p>
                  </div>
                </Link>
              ))}
            </MobileCarousel>
          </div>
        </section>
      ) : null}

    </div>
  );
}
