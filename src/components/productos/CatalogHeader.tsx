import Link from 'next/link';
import type { ReactNode } from 'react';
import ActionButton from '@/components/ActionButton';
import { GOOGLE_REVIEWS, formatGoogleRating } from '@/data/googleReviews';
import { FREE_SHIPPING_MIN_STAMPS } from '@/lib/shipping/freeShipping';

type Crumb = { label: string; href?: string };

/**
 * Encabezado de los listados (/productos, /sellos/estandar). Desktop: el H1 a la izquierda; a la
 * derecha, el texto arranca a la altura del tope del H1 y la línea de datos cae sobre su línea de
 * base (el padding inferior usa la misma escala que el H1). En celular: título, texto y un solo botón.
 */
export default function CatalogHeader({
  crumbs,
  title,
  text,
  primary,
  secondary,
  priceFrom,
  facts = ['Listo en 72 hs hábiles', `Envío gratis desde ${FREE_SHIPPING_MIN_STAMPS} sellos`],
}: {
  crumbs: Crumb[];
  title: ReactNode;
  text: ReactNode;
  primary: { label: string; href: string };
  secondary?: { label: string; href: string };
  priceFrom: number;
  /** Datos entre el precio y la nota de Google. */
  facts?: string[];
}) {
  return (
    <header className="px-4 pb-7 pt-5 md:px-5 md:pb-12 md:pt-8 xl:pb-14 xl:pt-10">
      <nav aria-label="Ruta de navegación" className="text-[11px] uppercase tracking-[0.14em] text-neutral-500">
        <ol className="flex flex-wrap items-center gap-2">
          {crumbs.map((crumb, index) => (
            <li key={crumb.label} className="flex items-center gap-2">
              {index > 0 ? <span aria-hidden>/</span> : null}
              {crumb.href ? (
                <Link href={crumb.href} className="hover:text-neutral-900">
                  {crumb.label}
                </Link>
              ) : (
                <span aria-current="page" className="text-neutral-900">
                  {crumb.label}
                </span>
              )}
            </li>
          ))}
        </ol>
      </nav>

      <div className="mt-3 grid grid-cols-1 gap-5 md:mt-6 xl:grid-cols-2 xl:gap-10">
        <h1 className="max-w-[14ch] text-[2.25rem] font-semibold leading-[1.02] tracking-[-0.035em] text-neutral-950 sm:text-[3rem] xl:text-[clamp(3.5rem,5.2vw,5.25rem)]">
          {title}
        </h1>

        <div className="flex flex-col gap-5 xl:ml-auto xl:w-[31rem] xl:justify-between xl:gap-0 xl:pb-[calc(clamp(3.5rem,5.2vw,5.25rem)*0.151-4px)] xl:pt-[0.3rem]">
          <div className="flex flex-col gap-5">
            <p className="max-w-[28rem] text-[15px] leading-relaxed text-neutral-700 xl:text-[14px] xl:leading-[1.55]">
              {text}
            </p>
            <div className="flex items-center gap-6">
              <ActionButton href={primary.href} variant="primary" className="min-h-[48px] w-full sm:w-auto xl:min-h-[40px]">
                {primary.label}
              </ActionButton>
              {secondary ? (
                <a
                  href={secondary.href}
                  className="hidden min-h-[40px] items-center text-[13px] font-semibold text-neutral-900 underline decoration-neutral-300 underline-offset-4 hover:decoration-neutral-900 sm:inline-flex"
                >
                  {secondary.label}
                </a>
              ) : null}
            </div>
          </div>
          <ul className="hidden justify-between gap-x-4 whitespace-nowrap border-t border-neutral-300 pt-2 text-[12px] leading-4 text-neutral-600 md:flex">
            <li>
              Desde <strong className="font-semibold text-neutral-950">${priceFrom.toLocaleString('es-AR')}</strong>
            </li>
            {facts.map((fact) => (
              <li key={fact}>{fact}</li>
            ))}
            <li>
              <a href={GOOGLE_REVIEWS.url} target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:underline">
                <strong className="font-semibold text-neutral-950">{formatGoogleRating()}</strong> en Google
              </a>
            </li>
          </ul>
        </div>
      </div>
    </header>
  );
}
