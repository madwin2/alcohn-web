import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import ActionButton from '@/components/ActionButton';
import CatalogHeader from '@/components/productos/CatalogHeader';
import { accessories, getAccessoryTransferPrice } from '@/data/accessories';
import { INSTALLMENTS_WITHOUT_INTEREST, TRANSFER_DISCOUNT_PERCENT } from '@/lib/installments';
import { absoluteUrl, buildBreadcrumbJsonLd, createPageMetadata } from '@/lib/seo';

/** Los precios de accesorios cambian por fecha: regenerar cada 10 minutos. */
export const revalidate = 600;

export const metadata: Metadata = createPageMetadata({
  title: 'Accesorios para sellos de bronce | Calentador, mango y base | Alcohn',
  description:
    'Calentador eléctrico, mango de golpe y base de aluminio para remachadora. Complementos para marcar cuero y madera con sellos de bronce.',
  path: '/accesorios',
});

const breadcrumbJsonLd = buildBreadcrumbJsonLd([
  { name: 'Inicio', path: '/' },
  { name: 'Productos', path: '/productos' },
  { name: 'Accesorios', path: '/accesorios' },
]);

const collectionPageJsonLd = {
  '@context': 'https://schema.org',
  '@type': 'CollectionPage',
  name: 'Accesorios para sellos de bronce',
  url: absoluteUrl('/accesorios'),
  mainEntity: {
    '@type': 'ItemList',
    itemListElement: accessories.map((accessory, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      url: absoluteUrl(`/accesorios/${accessory.slug}`),
      name: accessory.title,
    })),
  },
};

/** Qué accesorio corresponde a cada forma de marcar (datos tomados de cada ficha). */
const guide = [
  {
    process: 'Por calor',
    slug: 'calentador-electrico',
    copy: 'Calienta el sello sin fuego directo. Para cuero, madera, alimentos y uso frecuente en taller.',
  },
  {
    process: 'Por golpe, en frío',
    slug: 'mango-de-golpe',
    copy: 'Se enrosca al sello y se martilla. Para cuero, con sellos de hasta 3×3 cm.',
  },
  {
    process: 'Por presión',
    slug: 'base-aluminio-remachadora',
    copy: 'Monta el sello en remachadora o prensa para lograr una presión pareja en cada marca.',
  },
];

export default function AccesoriosPage() {
  const minPrice = Math.min(...accessories.map(getAccessoryTransferPrice));

  return (
    <div className="min-h-screen bg-[#f7f7f5]">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(collectionPageJsonLd) }} />

      <CatalogHeader
        crumbs={[
          { label: 'Inicio', href: '/' },
          { label: 'Productos', href: '/productos' },
          { label: 'Accesorios' },
        ]}
        title="Accesorios para sellos de bronce"
        text="Calentador eléctrico, mango de golpe y base para remachadora: lo necesario para marcar con tu sello en el taller."
        primary={{ label: 'Ver accesorios', href: '#catalogo-accesorios' }}
        secondary={{ label: 'Ver sellos', href: '/productos' }}
        priceFrom={minPrice}
        facts={['Envío a todo el país', `${INSTALLMENTS_WITHOUT_INTEREST} cuotas sin interés`]}
      />

      <section aria-labelledby="catalogo-accesorios">
        <div className="flex items-end justify-between gap-8 border-t border-neutral-300 px-4 pb-4 pt-5 md:px-5 md:pb-5 md:pt-6">
          <h2
            id="catalogo-accesorios"
            className="flex scroll-mt-24 items-baseline gap-3 text-[1.25rem] font-semibold leading-tight tracking-[-0.02em] text-neutral-950 md:gap-4 md:text-[1.5rem]"
          >
            <span aria-hidden className="font-mono text-[11px] font-normal tracking-normal text-neutral-500">
              01
            </span>
            Accesorios
          </h2>
          <p className="hidden max-w-[26rem] text-right text-[13px] leading-relaxed text-neutral-600 md:block">
            Funcionan con la rosca estándar de los sellos Alcohn.
          </p>
        </div>

        <ul className="grid grid-cols-1 border-t border-neutral-200 sm:grid-cols-2 lg:grid-cols-3">
          {accessories.map((accessory, index) => {
            const processLabel = guide.find((row) => row.slug === accessory.slug)?.process;
            return (
              <li key={accessory.slug} className="border-b border-neutral-200 sm:border-r">
                <Link
                  href={`/accesorios/${accessory.slug}`}
                  className="group flex h-full flex-col focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-neutral-900"
                >
                  <div className="relative aspect-[4/3] overflow-hidden bg-white">
                    <Image
                      src={accessory.image}
                      alt={accessory.title}
                      fill
                      priority={index === 0}
                      sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                      className="object-contain p-6 transition-transform duration-700 ease-out group-hover:scale-[1.03] motion-reduce:transition-none md:p-10"
                    />
                  </div>
                  <div className="flex flex-1 flex-col gap-1 px-4 pb-5 pt-4 md:px-5 md:pb-6">
                    <p className="text-[10px] uppercase tracking-[0.14em] text-neutral-500">
                      {processLabel ?? 'Accesorio'}
                    </p>
                    <h3 className="text-[16px] font-semibold leading-snug tracking-[-0.01em] text-neutral-950 md:text-[18px]">
                      {accessory.title}
                    </h3>
                    <p className="max-w-[34rem] text-[13px] leading-relaxed text-neutral-600 md:text-[14px]">
                      {accessory.heroDescription ?? accessory.description}
                    </p>
                    <div className="mt-auto flex items-baseline justify-between gap-4 pt-4">
                      <p className="text-[13px] text-neutral-700 md:text-sm">
                        Desde{' '}
                        <span className="font-semibold text-neutral-950">
                          ${getAccessoryTransferPrice(accessory).toLocaleString('es-AR')}
                        </span>
                      </p>
                      <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-neutral-900">
                        Ver producto
                        <span aria-hidden className="ml-1.5 inline-block transition-transform group-hover:translate-x-1 motion-reduce:transition-none">
                          →
                        </span>
                      </span>
                    </div>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
        <p className="px-4 pt-3 text-[11.5px] leading-relaxed text-neutral-500 md:px-5 md:text-[12px]">
          Precios por transferencia ({TRANSFER_DISCOUNT_PERCENT}% off). Con tarjeta, hasta {INSTALLMENTS_WITHOUT_INTEREST}{' '}
          cuotas sin interés.
        </p>
      </section>

      <section aria-labelledby="que-accesorio" className="mt-14 md:mt-20">
        <div className="grid grid-cols-1 border-t border-neutral-300 xl:grid-cols-2">
          <div className="px-4 py-7 md:px-5 md:py-12 xl:border-r xl:border-neutral-300 xl:pr-[clamp(2.5rem,4vw,5rem)]">
            <p className="font-mono text-[11px] text-neutral-500">02</p>
            <h2
              id="que-accesorio"
              className="mt-3 text-[1.375rem] font-semibold leading-tight tracking-[-0.02em] text-neutral-950 md:text-[1.75rem]"
            >
              ¿Qué accesorio necesito?
            </h2>
            <p className="mt-4 max-w-[40rem] text-[14px] leading-relaxed text-neutral-700 md:mt-5 md:text-[15px]">
              Depende de cómo vas a marcar. El sello de bronce es el mismo; cambia la forma de transferir el relieve al
              material. Si todavía no tenés el sello, empezá por{' '}
              <Link href="/productos" className="text-neutral-900 underline decoration-[var(--alcohn-bronze)] underline-offset-2">
                elegirlo según el material
              </Link>
              .
            </p>
          </div>

          <dl className="border-t border-neutral-300 xl:border-t-0">
            {guide.map((row) => {
              const accessory = accessories.find((item) => item.slug === row.slug);
              if (!accessory) return null;
              return (
                <div
                  key={row.slug}
                  className="grid grid-cols-1 gap-1 border-b border-neutral-200 px-4 py-5 md:grid-cols-[10rem_1fr] md:gap-6 md:px-5 md:py-7"
                >
                  <dt className="text-[10.5px] uppercase tracking-[0.14em] text-neutral-500 md:pt-1">{row.process}</dt>
                  <dd>
                    <Link
                      href={`/accesorios/${row.slug}`}
                      className="text-[15px] font-semibold text-neutral-950 underline decoration-neutral-300 underline-offset-4 hover:decoration-neutral-900"
                    >
                      {accessory.title}
                    </Link>
                    <p className="mt-1 text-[13px] leading-relaxed text-neutral-600 md:text-[14px]">{row.copy}</p>
                  </dd>
                </div>
              );
            })}
          </dl>
        </div>
      </section>

      <section className="mt-14 border-t border-[var(--alcohn-bronze)] bg-[var(--alcohn-ink)] px-4 py-12 text-white md:mt-20 md:px-5 md:py-16">
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2 xl:items-end xl:gap-10">
          <h2 className="max-w-[18ch] text-[1.85rem] font-semibold leading-[1.08] tracking-[-0.025em] md:text-[2.5rem]">
            ¿Todavía no tenés tu sello?
          </h2>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center xl:justify-end">
            <ActionButton
              href="/buy?mode=custom"
              variant="secondary"
              className="min-h-[48px] w-full border-white bg-white px-6 text-neutral-900 hover:bg-neutral-100 sm:w-auto"
            >
              Subir logo y ver mi sello
            </ActionButton>
            <Link
              href="/sellos/estandar"
              className="inline-flex min-h-[44px] items-center justify-center text-sm font-semibold text-white/85 underline decoration-white/30 underline-offset-4 hover:text-white"
            >
              Ver sellos estándar
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
