import Image from 'next/image';
import Link from 'next/link';
import AboutHeroSection from '@/components/AboutHeroSection';
import AlcohnTeamSection from '@/components/AlcohnTeamSection';
import AlcohnValuesSection from '@/components/AlcohnValuesSection';
import SalesCtaBand from '@/components/SalesCtaBand';
import StoryPhraseStrip from '@/components/StoryPhraseStrip';
import WhyChooseDifferentiatorsSection from '@/components/WhyChooseDifferentiatorsSection';
import { marketBreadcrumbJsonLd } from '@/lib/markets/infoPages';
import { marketBuyPath, marketPath } from '@/lib/markets/paths';
import type { MarketCode } from '@/lib/markets/types';
import { localizeTree } from '@/lib/markets/localizeTree';

type SobreAlcohnPageContentProps = {
  market: MarketCode;
};

function SobreAlcohnPageContentInner({ market }: SobreAlcohnPageContentProps) {
  const breadcrumbJsonLd = marketBreadcrumbJsonLd(market, [
    { name: 'Inicio', path: '/' },
    { name: 'Sobre Alcohn', path: '/sobre-alcohn' },
  ]);

  return (
    <div className="atelier-page min-h-screen pb-10 md:pb-16">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <AboutHeroSection />

      <div className="relative z-10">
        <div className="container mx-auto px-4 md:px-8 max-w-7xl pt-6 md:pt-8">
          <section className="mb-20 technical-sheet">
            <div className="relative z-10 grid grid-cols-1 lg:grid-cols-[0.44fr_0.56fr]">
              <div className="relative min-h-[240px] border-b lg:border-b-0 lg:border-r border-[var(--alcohn-line)] md:min-h-[320px] lg:min-h-0">
                <Image
                  src="/images/nosotros/mecanizado-cnc-precision.webp"
                  alt="Mecanizado CNC de precisión en el taller Alcohn"
                  fill
                  sizes="(min-width: 1024px) 44vw, 100vw"
                  className="object-cover"
                />
              </div>
              <div className="p-6 md:p-10 lg:p-12">
                <p className="craft-label mb-4">Historia</p>
                <h2 className="mb-5 text-3xl md:text-5xl font-semibold tracking-tight leading-tight text-neutral-950">
                  Un sello no es un pedazo de bronce
                </h2>
                <div className="space-y-5 text-sm md:text-base leading-relaxed text-neutral-700">
                  <p>
                    Alcohn nació en Mar del Plata como un taller de diseño industrial con una misión
                    clara: unir la precisión de la tecnología CNC con el alma artesanal de los oficios
                    tradicionales.
                  </p>
                  <p>
                    Cada sello está pensado para sentirse como una pieza de joyería industrial: una
                    herramienta duradera, clara y lista para llevar la identidad de una marca al
                    producto final.
                  </p>
                </div>
              </div>
            </div>
          </section>
        </div>

        <StoryPhraseStrip />

        <div className="container mx-auto max-w-7xl px-4 md:px-8">
          <section className="mb-20 technical-sheet" aria-labelledby="compromiso-alcohn-heading">
            <div className="relative z-10 grid grid-cols-1 lg:grid-cols-[0.44fr_0.56fr]">
              <div className="border-b border-[var(--alcohn-line)] p-6 md:p-10 lg:border-b-0 lg:border-r lg:p-12">
                <p className="craft-label mb-4">Nuestro compromiso</p>
                <h2
                  id="compromiso-alcohn-heading"
                  className="text-3xl font-semibold tracking-tight leading-tight text-neutral-950 md:text-5xl"
                >
                  No nos interesa solo venderte un sello
                </h2>
              </div>
              <div className="p-6 md:p-10 lg:p-12">
                <div className="space-y-5 text-sm leading-relaxed text-neutral-700 md:text-base">
                  <p>
                    Lo que más nos importa es que puedas usar tu sello, que te sirva en tu trabajo y
                    que te ayude a crecer como profesional. Queremos que el vínculo siga mucho después
                    de la compra.
                  </p>
                  <p>
                    Por eso, si algo sale mal, nos hacemos cargo aunque no haya sido culpa nuestra:
                  </p>
                  <ul className="space-y-3 border-l border-[var(--alcohn-bronze)] pl-5">
                    <li>
                      <span className="font-semibold text-neutral-950">Si el correo pierde tu sello,</span>{' '}
                      lo fabricamos de nuevo y te lo enviamos.
                    </li>
                    <li>
                      <span className="font-semibold text-neutral-950">Si tiene un problema,</span>{' '}
                      lo rehacemos sin costo, sin límite de tiempo: tiene garantía de por vida.
                    </li>
                    <li>
                      <span className="font-semibold text-neutral-950">
                        Si lo perdiste o te equivocaste en el diseño,
                      </span>{' '}
                      escribinos igual. Buscamos la forma de ayudarte a resolverlo.
                    </li>
                  </ul>
                  <p>
                    Cuando un cliente tiene un problema, lo ayudamos. Así trabajamos desde el primer
                    sello.{' '}
                    <Link
                      href={marketPath(market, '/politica-devoluciones')}
                      className="font-medium text-neutral-950 underline underline-offset-2"
                    >
                      Ver garantía y compromiso
                    </Link>
                  </p>
                </div>
              </div>
            </div>
          </section>

          <WhyChooseDifferentiatorsSection />

          <AlcohnTeamSection market={market} />

          <AlcohnValuesSection />

          <SalesCtaBand
            title="La mejor forma de conocer Alcohn es probar tu marca en el flujo"
            copy="Subí tu logo, elegí uso y dejá que la web te muestre el camino hacia muestra, precio y pago."
            primaryLabel="Subir logo y ver mi sello"
            primaryHref={marketBuyPath(market)}
            secondaryLabel="Ver proceso"
            secondaryHref={marketPath(market, '/proceso')}
            dark
          />
        </div>
      </div>
    </div>
  );
}

export default function SobreAlcohnPageContent(props: SobreAlcohnPageContentProps) {
  return localizeTree(SobreAlcohnPageContentInner(props), props.market);
}
