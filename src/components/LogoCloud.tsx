'use client';

import Image from 'next/image';
import { testimonials } from '@/data/testimonials';
import { useMarket } from '@/contexts/MarketContext';
import { marketBuyPath, marketPath } from '@/lib/markets/paths';
import ActionButton from './ActionButton';
import BrandGallery from './home/BrandGallery';
import { localizeTree } from '@/lib/markets/localizeTree';

interface LogoCloudProps {
  compact?: boolean;
}

/** Reseña real de Google (marroquinería), en vez de una cita sin respaldo. */
const featuredReview = testimonials.find((item) => item.name === 'Andrea Leone');

function LogoCloudContent({ compact = false }: LogoCloudProps) {
  const { market } = useMarket();
  return (
    <>
      <BrandGallery />
      <section
        className={`${compact ? 'py-10 md:py-16' : 'py-10 md:py-24'} atelier-page border-b border-[var(--alcohn-line)]`}
      >
      <div className="container mx-auto max-w-7xl px-4 md:px-8">
        <div data-scroll-panel className="technical-sheet">
          <div className="grid grid-cols-1 gap-0 lg:grid-cols-[0.48fr_0.52fr] lg:items-stretch">
            <div
              data-scroll-card
              className="relative min-h-[250px] md:min-h-[340px] lg:min-h-0 lg:border-r lg:border-[var(--alcohn-line)]"
            >
              <Image
                src="/images/inicio/billetera-cuero-marca-taller.webp"
                alt="Billetera de cuero con marca aplicada en taller artesanal"
                width={1200}
                height={720}
                className="absolute inset-0 h-full w-full object-cover"
              />
            </div>
            <div className="flex flex-col justify-between p-6 md:p-10 lg:p-12">
              {featuredReview ? (
                <figure className="flex flex-col items-center text-center md:hidden">
                  <blockquote className="max-w-md text-[1.35rem] font-semibold italic leading-snug tracking-tight text-neutral-950">
                    &ldquo;{featuredReview.quote}&rdquo;
                  </blockquote>
                  <figcaption className="mt-4 text-sm text-neutral-600">
                    {featuredReview.name} — Reseña de Google
                  </figcaption>
                </figure>
              ) : null}

              <div className="hidden md:flex md:h-full md:w-full md:flex-col md:justify-between">
                <div>
                  <p className="craft-label mb-5">Caso aplicado</p>
                  <p className="max-w-2xl text-4xl font-semibold leading-tight tracking-tight text-neutral-950">
                    Una marca visible convierte una pieza artesanal en un producto más fácil de recordar, fotografiar y volver a comprar.
                  </p>
                </div>

                <div className="mt-10 grid grid-cols-3 gap-3">
                  <div data-scroll-card className="technical-dash border border-dashed border-[var(--alcohn-line)] bg-white/50 p-4 text-left">
                    <p className="text-2xl font-semibold text-neutral-950">Un sello</p>
                    <p className="mt-1 text-xs leading-snug text-neutral-600">múltiples materiales</p>
                  </div>
                  <div data-scroll-card className="technical-dash border border-dashed border-[var(--alcohn-line)] bg-white/50 p-4 text-left">
                    <p className="text-2xl font-semibold text-neutral-950">+9</p>
                    <p className="mt-1 text-xs leading-snug text-neutral-600">usos y materiales</p>
                  </div>
                  <div data-scroll-card className="technical-dash border border-dashed border-[var(--alcohn-line)] bg-white/50 p-4 text-left">
                    <p className="text-2xl font-semibold text-neutral-950">Bronce</p>
                    <p className="mt-1 text-xs leading-snug text-neutral-600">para toda la vida</p>
                  </div>
                </div>

                <div className="mt-10 flex flex-row gap-3">
                  <ActionButton href={marketBuyPath(market)} variant="primary">
                    Diseñar el mío
                  </ActionButton>
                  <ActionButton href={marketPath(market, '/casos-reales')} variant="ghost">
                    Ver casos reales
                  </ActionButton>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      </section>
    </>
  );
}

export default function LogoCloud(props: LogoCloudProps) {
  const { market } = useMarket();
  return localizeTree(LogoCloudContent(props), market);
}
