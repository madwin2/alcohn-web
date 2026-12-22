import Image from 'next/image';
import Link from 'next/link';
import Hero from '@/components/Hero';
import ActionButton from '@/components/ActionButton';
import LogoCloud from '@/components/LogoCloud';
import BeforeAfterStrip from '@/components/BeforeAfterStrip';
import HomeScrollShell from '@/components/animations/HomeScrollShell';
import ProcessStory from '@/components/process/ProcessStory';
import StampRain from '@/components/home/StampRain';
import UsesScrollStory from '@/components/home/UsesScrollStory';
import MobileCarousel from '@/components/MobileCarousel';
import MobileOverlayCarousel from '@/components/MobileOverlayCarousel';
import InternationalBuySteps from '@/components/market/InternationalBuySteps';
import MarketTrustStrip from '@/components/market/MarketTrustStrip';
import { getStampPriceFrom, stampUseCases } from '@/data/stampUseCases';
import { isStampUseCaseAvailableInMarket } from '@/lib/markets/catalog';
import {
  buildHomeWebsiteJsonLd,
  getHomeDesignCtaHref,
  getHomeDesignCtaLabel,
  getHomeFinalCta,
  getHomeHeroSubtitle,
  getHomeHeroTitle,
  getHomePrimaryCta,
  getHomeSecondaryCta,
  homePriceFromLabel,
} from '@/lib/markets/home';
import { marketPath } from '@/lib/markets/paths';
import type { InternationalMarketCode, MarketCode } from '@/lib/markets/types';
import { getCustomStampMinPrice } from '@/lib/pricing';
import { localizeTree } from '@/lib/markets/localizeTree';
import FaqList from '@/components/FaqList';
import { getFaqs } from '@/data/faq';
import { FREE_SHIPPING_MIN_STAMPS } from '@/lib/shipping/freeShipping';

/** Preguntas que más frenan la compra: se muestran en la home (el resto, en /faq). */
const HOME_FAQ_QUESTIONS = [
  '¿Puedo comprar sin tener el logo listo?',
  '¿Cómo sé qué medida elegir?',
  '¿Cuánto tarda la fabricación?',
  '¿Cuánto sale el envío?',
];

const materialProofs = [
  {
    label: 'Cuero',
    title: 'Marroquinería Profesional',
    image: '/images/no%20solo%20fabricamos/a%20mano.jpeg',
    alt: 'Marroquinería profesional con productos hechos a mano',
  },
  {
    label: 'Madera',
    title: 'Carpintería Profesional',
    image: '/images/inicio/madera-carpinteria-profesional.webp',
    alt: 'Carpintería profesional con marca en madera',
  },
  {
    label: 'Alimentos',
    title: 'Diferenciación',
    image: '/images/no%20solo%20fabricamos/inferno.jpeg',
    alt: 'Diferenciación de productos alimenticios con sello personalizado',
  },
  {
    label: 'Packaging',
    title: 'Artículos únicos',
    image: '/images/inicio/cuero.webp',
    alt: 'Artículos únicos con presentación de marca',
  },
];

const beforeAfterImages = [
  {
    src: '/images/transforma/antes-despues-logo-sello-01.jpeg',
    alt: 'Sello de bronce personalizado con diseño en relieve',
  },
  {
    src: '/images/transforma/antes-despues-sello-cuero-02.jpeg',
    alt: 'Marca aplicada en cuero con sello de bronce',
  },
  {
    src: '/images/transforma/antes-despues-estampado-cuero-03.jpeg',
    alt: 'Estampado en cuero con sello personalizado',
  },
  {
    src: '/images/transforma/antes-despues-producto-cuero-04.jpeg',
    alt: 'Producto terminado con marca en cuero en el taller',
  },
];

type HomeLandingProps = {
  market: MarketCode;
};

function HomeLandingContent({ market }: HomeLandingProps) {
  const customStampMinPrice = getCustomStampMinPrice();
  const primaryCta = getHomePrimaryCta(market);
  const secondaryCta = getHomeSecondaryCta(market);
  const designCtaHref = getHomeDesignCtaHref(market);
  const designCtaLabel = getHomeDesignCtaLabel(market);
  const finalCta = getHomeFinalCta(market);
  const marketFaqs = getFaqs(market);
  const homeFaqs = HOME_FAQ_QUESTIONS.map((q) => marketFaqs.find((f) => f.question === q)).filter(
    (f): f is NonNullable<typeof f> => Boolean(f)
  );

  const oficioMaterialBlocks = stampUseCases
    .filter(
      (useCase) => useCase.listed !== false && isStampUseCaseAvailableInMarket(useCase.slug, market)
    )
    .map((useCase) => ({
      oficio: useCase.oficio,
      material: useCase.material,
      image: useCase.heroImage,
      alt: useCase.heroAlt,
      href: marketPath(market, `/sellos/${useCase.slug}`),
      priceLabel: homePriceFromLabel(getStampPriceFrom(useCase.buyMaterial), market),
    }));

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(buildHomeWebsiteJsonLd(market)) }}
      />
      <HomeScrollShell>
        <Hero
          title={getHomeHeroTitle(market)}
          subtitle={getHomeHeroSubtitle(market)}
          primaryCta={primaryCta}
          secondaryCta={secondaryCta}
          priceFrom={customStampMinPrice}
          mobileCta={{
            primary: { text: 'Elegí tu sello', href: '#usos' },
            secondary: { text: 'Probar con mi logo', href: designCtaHref },
          }}
        />

        {market !== 'ar' && (
          <section className="relative z-[1] -mt-px border-t border-[var(--alcohn-line)] bg-[var(--alcohn-paper)] py-4 md:py-5">
            <div className="w-full px-4 md:px-5">
              <MarketTrustStrip market={market as InternationalMarketCode} />
            </div>
          </section>
        )}

        <ProcessStory
          designHref={designCtaHref}
          designLabel={designCtaLabel}
          casesHref={marketPath(market, '/casos-reales')}
          aboutHref={marketPath(market, '/sobre-alcohn')}
        />

        {market !== 'ar' && (
          <div className="max-md:order-1">
            <InternationalBuySteps market={market as InternationalMarketCode} />
          </div>
        )}

        <section id="lo-transforma" className="atelier-page border-b border-[var(--alcohn-line)] py-6 max-md:order-3 md:py-24">
          <div className="w-full px-4 md:px-5">
            <div
              data-scroll-panel
              className="flex flex-col max-md:gap-0 md:technical-sheet md:blueprint-sheet md:mobile-clean-sheet md:gap-0"
            >
              <div
                data-scroll-panel-mobile
                className="max-md:border max-md:border-[var(--alcohn-line)] max-md:bg-[var(--alcohn-surface)] max-md:overflow-hidden md:contents"
              >
                <div className="grid grid-cols-1 lg:grid-cols-[0.58fr_0.42fr]">
                  <div className="p-4 md:p-10 lg:p-12">
                    <p className="craft-label mb-4 md:mb-5">Antes y después</p>
                    <h2 className="max-w-4xl text-[1.55rem] font-semibold leading-[1.06] tracking-tight text-neutral-950 sm:text-4xl md:text-[2.65rem] lg:text-[2.85rem] xl:text-5xl xl:leading-[1.06]">
                      <span className="block">Un sello no decora tu producto.</span>
                      <span className="block">
                        <span data-title-keyword className="title-keyword">
                          <span className="title-keyword__fill" aria-hidden="true" />
                          Lo transforma.
                        </span>
                      </span>
                    </h2>
                  </div>

                  <div className="flex flex-col justify-between gap-4 max-md:border-t-0 border-t border-[var(--alcohn-line)] p-4 md:gap-7 md:p-10 lg:border-l lg:border-t-0 lg:p-12">
                    <p className="max-w-md text-sm leading-relaxed text-neutral-700 md:text-base">
                      <span className="md:hidden">
                        Ver la marca aplicada cambia al instante cómo se percibe el producto.
                      </span>
                      <span className="hidden md:inline">
                        El antes y después muestra el aporte de valor sin explicar de más: una marca visible cambia la percepción del producto.
                      </span>
                    </p>
                    <div className="flex justify-start">
                      <ActionButton href={designCtaHref} variant="primary">
                        {designCtaLabel}
                      </ActionButton>
                    </div>
                  </div>
                </div>

                <div className="md:border-t md:border-[var(--alcohn-line)]">
                  <BeforeAfterStrip images={beforeAfterImages} />
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="usos" className="atelier-page scroll-mt-20 border-y border-[var(--alcohn-line)] pt-7 max-md:order-1 md:py-0">
          {/* Celular: título y carrusel. Desktop: la secuencia con scroll (UsesScrollStory). */}
          {/*
            Celular: título y bajada sobre el papel (sin tarjeta contenedora) y la lista de usos a todo
            el ancho, una franja pegada a la otra. Todos a la vista, cada franja enlaza a su ficha.
          */}
          <div className="md:hidden">
            <div className="px-4 pb-5">
              <p className="craft-label mb-3">Usos, materiales y oficios</p>
              <h2 className="text-[1.75rem] font-semibold leading-tight tracking-tight text-neutral-950">
                ¿Para qué lo vas a usar?
              </h2>
              <p className="mt-2.5 text-[15px] leading-relaxed text-neutral-700">
                Elegí el material a marcar, subí tu logo y elegí la medida.
              </p>
            </div>
                <ul className="flex flex-col">
                  {oficioMaterialBlocks.map((block, index) => (
                    <li key={`${block.oficio}-${block.material}`}>
                      <Link
                        href={block.href}
                        className="group relative flex h-[84px] items-center overflow-hidden bg-neutral-900 text-white active:opacity-90"
                      >
                        <Image
                          src={block.image}
                          alt={block.alt}
                          fill
                          sizes="100vw"
                          className="object-cover transition-transform duration-500 group-active:scale-[1.03]"
                        />
                        <span
                          aria-hidden="true"
                          className="absolute inset-0 bg-[linear-gradient(90deg,rgba(17,16,14,0.92)_0%,rgba(17,16,14,0.7)_48%,rgba(17,16,14,0.15)_100%)]"
                        />
                        <span className="relative z-10 flex w-full items-center gap-3 pl-4 pr-3">
                          <span className="w-5 shrink-0 font-mono text-[10px] text-white/55">
                            {String(index + 1).padStart(2, '0')}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[17px] font-semibold leading-tight tracking-tight">
                              {block.oficio}
                            </span>
                            <span className="mt-1 block truncate text-[11px] font-semibold uppercase tracking-wide text-white/80">
                              {block.material} · {block.priceLabel}
                            </span>
                          </span>
                          <span
                            aria-hidden="true"
                            className="grid h-9 w-9 shrink-0 place-items-center border border-white/35 bg-black/20 text-white"
                          >
                            <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 fill-none stroke-current" strokeWidth="1.6">
                              <path d="m6 3 5 5-5 5" />
                            </svg>
                          </span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
          </div>
          <UsesScrollStory blocks={oficioMaterialBlocks} className="max-md:hidden" />
        </section>

        {market === 'ar' && (
          <section
            aria-label="Envío gratis"
            className="border-y border-[var(--alcohn-bronze)] bg-[var(--alcohn-ink)] py-4 text-white max-md:order-2 md:py-5"
          >
            <div className="flex w-full flex-col items-start gap-1 px-4 sm:flex-row sm:items-center sm:justify-between md:px-5">
              <p className="text-[15px] font-semibold tracking-tight md:text-lg">
                Llevando {FREE_SHIPPING_MIN_STAMPS} sellos o más, el envío es gratis.
              </p>
              <p className="text-[13px] text-white/75 md:text-sm">
                Mismo logo en varios tamaños o un sello para cada producto.
              </p>
            </div>
          </section>
        )}

        {/* Caen sellos hasta llenar la pantalla → "Más de 8000 sellos hechos" → caen → "En nosotros confían…". */}
        <StampRain className="max-md:order-2" />

        <section className="atelier-page border-b border-[var(--alcohn-line)] py-6 max-md:hidden md:py-24">
          <div className="w-full px-4 md:px-5">
            <div
              data-scroll-panel
              className="flex flex-col gap-4 md:technical-sheet md:blueprint-sheet md:mobile-clean-sheet lg:grid lg:grid-cols-[0.42fr_0.58fr] lg:gap-0"
            >
              <div
                data-scroll-panel-mobile
                className="max-md:border max-md:border-[var(--alcohn-line)] max-md:bg-[var(--alcohn-surface)] lg:contents"
              >
                <div className="flex flex-col justify-start p-4 md:border-b md:border-[var(--alcohn-line)] md:p-10 lg:border-b-0 lg:border-r lg:p-12 lg:pt-10 xl:pt-12">
                  <p className="craft-label mb-4 md:mb-5">Más que fabricación</p>
                  <h2 className="text-[1.5rem] font-semibold leading-[1.08] tracking-tight text-neutral-950 sm:text-4xl md:text-[2.65rem] lg:text-[2.85rem] xl:text-5xl xl:leading-[1.06]">
                    <span className="md:hidden">
                      No solo fabricamos sellos: ayudamos a transformar oficio en marca.
                    </span>
                    <span className="hidden md:block">
                      <span className="block">No solo fabricamos sellos</span>
                      <span className="block">de bronce personalizados:</span>
                      <span className="block">
                        ayudamos a{' '}
                        <span data-title-keyword className="title-keyword">
                          <span className="title-keyword__fill" aria-hidden="true" />
                          transformar
                        </span>{' '}
                        un trabajo
                      </span>
                      <span className="block">
                        en una marca con{' '}
                        <span data-title-keyword className="title-keyword">
                          <span className="title-keyword__fill" aria-hidden="true" />
                          identidad propia
                        </span>
                        .
                      </span>
                    </span>
                  </h2>
                </div>

                <div className="md:hidden">
                  <MobileOverlayCarousel
                    items={materialProofs.map((item) => ({
                      key: item.label,
                      image: item.image,
                      alt: item.alt,
                      caption: { label: item.label, title: item.title },
                    }))}
                  />
                </div>

                <div className="hidden md:block">
                  <MobileCarousel rowClassName="md:grid md:grid-cols-2" hint="Deslizá materiales">
                    {materialProofs.map((item, index) => (
                      <article
                        key={item.label}
                        data-scroll-card
                        className={`mobile-snap-card group md:min-w-0 md:border-0 md:bg-transparent md:p-4 ${index < 2 ? 'md:border-b' : ''} ${index % 2 === 0 ? 'md:border-r' : ''}`}
                      >
                        <div className="material-frame relative aspect-[4/3] overflow-hidden">
                          <Image
                            src={item.image}
                            alt={item.alt}
                            fill
                            sizes="(min-width: 768px) 33vw, 85vw"
                            className="object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                          />
                        </div>
                        <div className="pt-4">
                          <p className="craft-label mb-2">{item.label}</p>
                          <h3 className="text-base font-semibold leading-snug text-neutral-950">{item.title}</h3>
                        </div>
                      </article>
                    ))}
                  </MobileCarousel>
                </div>
              </div>
            </div>
          </div>
        </section>

        <div className="max-md:order-6">
          <LogoCloud />
        </div>

        {homeFaqs.length > 0 && (
          <section className="atelier-page border-t border-[var(--alcohn-line)] py-8 max-md:order-7 md:py-20">
            <div className="container mx-auto max-w-4xl px-4 md:px-8">
              <p className="craft-label mb-3">Preguntas frecuentes</p>
              <h2 className="mb-5 text-[1.5rem] font-semibold leading-tight tracking-tight text-neutral-950 md:mb-8 md:text-4xl">
                Antes de comprar.
              </h2>
              <FaqList faqs={homeFaqs} />
              <Link
                href={marketPath(market, '/faq')}
                className="mt-4 inline-flex min-h-[44px] items-center text-sm font-semibold text-neutral-900 underline decoration-[var(--alcohn-bronze)] underline-offset-4"
              >
                Ver todas las preguntas →
              </Link>
            </div>
          </section>
        )}

        <section data-final-cta className="border-t border-[var(--alcohn-bronze)] bg-[var(--alcohn-ink)] py-10 text-white max-md:order-8 md:py-12">
          <div className="w-full px-4 text-center md:px-5">
            <h2 className="mb-3 md:mb-4 text-[1.85rem] font-semibold tracking-tight text-white md:text-4xl leading-[1.1]">
              ¿Listo para marcar tu próximo producto?
            </h2>
            <p className="mx-auto mb-6 md:mb-8 max-w-2xl text-[15px] md:text-base text-neutral-300">
              <span className="md:hidden">{finalCta.descriptionMobile}</span>
              <span className="hidden md:inline">{finalCta.description}</span>
            </p>
            <div className="inline-flex w-full justify-center sm:w-auto">
              <ActionButton
                href={finalCta.href}
                variant="secondary"
                className="border-white bg-white text-neutral-900 hover:bg-neutral-100 w-full sm:w-auto min-h-[52px] md:min-h-[44px] px-6"
              >
                {finalCta.label}
              </ActionButton>
            </div>
          </div>
        </section>
      </HomeScrollShell>
    </>
  );
}

export default function HomeLanding(props: HomeLandingProps) {
  return localizeTree(HomeLandingContent(props), props.market);
}
