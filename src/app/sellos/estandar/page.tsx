import Link from 'next/link';
import ActionButton from '@/components/ActionButton';
import CatalogHeader from '@/components/productos/CatalogHeader';
import StandardCatalogGrid from '@/components/productos/StandardCatalogGrid';
import { getAllCollections, standardDesigns } from '@/lib/catalog';
import { INSTALLMENTS_WITHOUT_INTEREST, TRANSFER_DISCOUNT_PERCENT } from '@/lib/installments';
import { getStandardStampMinPrice } from '@/lib/pricing';
import { absoluteUrl } from '@/lib/seo';
import { FREE_SHIPPING_MIN_STAMPS } from '@/lib/shipping/freeShipping';

const CUSTOM_BUY_HREF = '/buy?mode=custom';

const collectionPageJsonLd = {
  '@context': 'https://schema.org',
  '@type': 'CollectionPage',
  name: 'Sellos estándar de bronce',
  url: absoluteUrl('/sellos/estandar'),
  mainEntity: {
    '@type': 'ItemList',
    itemListElement: standardDesigns.map((design, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      url: absoluteUrl(`/sellos/estandar/${design.slug}`),
      name: design.title,
    })),
  },
};

const facts: Array<{ label: string; value: string }> = [
  { label: 'Material', value: 'Bronce mecanizado en CNC' },
  { label: 'Medidas', value: 'De S a XL, según el diseño' },
  { label: 'Fabricación', value: '72 hs hábiles' },
  { label: 'Envío', value: `A todo el país · gratis desde ${FREE_SHIPPING_MIN_STAMPS} sellos` },
  {
    label: 'Pago',
    value: `${TRANSFER_DISCOUNT_PERCENT}% off por transferencia o ${INSTALLMENTS_WITHOUT_INTEREST} cuotas sin interés`,
  },
  { label: 'Incluye', value: 'Sello de bronce en la medida elegida y guía de uso' },
];

export default function SellosEstandarPage() {
  const minPrice = getStandardStampMinPrice();

  return (
    <div className="min-h-screen bg-[#f7f7f5]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(collectionPageJsonLd) }}
      />

      <CatalogHeader
        crumbs={[
          { label: 'Inicio', href: '/' },
          { label: 'Productos', href: '/productos' },
          { label: 'Sellos estándar' },
        ]}
        title="Sellos estándar de bronce"
        text="Diseños listos en bronce: elegís el motivo y la medida, y lo comprás online. Sin logo y sin esperar una muestra."
        primary={{ label: 'Ver diseños', href: '#catalogo-estandar' }}
        secondary={{ label: 'Prefiero mi logo', href: CUSTOM_BUY_HREF }}
        priceFrom={minPrice}
      />

      <section aria-labelledby="catalogo-estandar">
        <StandardCatalogGrid designs={standardDesigns} collections={getAllCollections()} />
        <p className="px-4 pt-3 text-[11.5px] leading-relaxed text-neutral-500 md:px-5 md:text-[12px]">
          Precios por transferencia ({TRANSFER_DISCOUNT_PERCENT}% off) para la medida más chica. Con tarjeta, hasta{' '}
          {INSTALLMENTS_WITHOUT_INTEREST} cuotas sin interés.
        </p>
      </section>

      <section aria-labelledby="como-se-compra" className="mt-14 md:mt-20">
        <div className="grid grid-cols-1 border-t border-neutral-300 xl:grid-cols-2">
          <div className="px-4 py-7 md:px-5 md:py-12 xl:border-r xl:border-neutral-300 xl:pr-[clamp(2.5rem,4vw,5rem)]">
            <p className="font-mono text-[11px] text-neutral-500">02</p>
            <h2
              id="como-se-compra"
              className="mt-3 text-[1.375rem] font-semibold leading-tight tracking-[-0.02em] text-neutral-950 md:text-[1.75rem]"
            >
              ¿Cómo se compra un sello estándar?
            </h2>
            <div className="mt-4 max-w-[40rem] space-y-4 text-[14px] leading-relaxed text-neutral-700 md:mt-5 md:text-[15px]">
              <p>
                Los <strong className="font-semibold text-neutral-900">sellos estándar</strong> son diseños ya
                preparados por Alcohn: motivos de campo, fútbol y patrios, mecanizados en bronce igual que un sello
                personalizado. Elegís el diseño, la medida, lo agregás al carrito y pagás online.
              </p>
              <p>
                Sirven para marcar cuero y madera, para regalos, series chicas o para sumar un detalle a tu producto sin
                tener un logo propio. Si querés tu marca, el camino es el{' '}
                <Link href={CUSTOM_BUY_HREF} className="text-neutral-900 underline decoration-[var(--alcohn-bronze)] underline-offset-2">
                  sello personalizado con tu logo
                </Link>
                ; y si buscás letras sueltas, mirá los{' '}
                <Link href="/abecedarios" className="text-neutral-900 underline decoration-[var(--alcohn-bronze)] underline-offset-2">
                  abecedarios de bronce
                </Link>
                .
              </p>
            </div>
          </div>

          <dl className="grid grid-cols-2 border-t border-neutral-300 xl:border-t-0">
            {facts.map((fact, index) => (
              <div
                key={fact.label}
                className={`border-b border-neutral-200 px-4 py-4 md:px-5 md:py-7 ${index % 2 === 0 ? 'border-r' : ''}`}
              >
                <dt className="text-[10.5px] uppercase tracking-[0.14em] text-neutral-500">{fact.label}</dt>
                <dd className="mt-1 text-[13px] font-medium leading-snug text-neutral-950 md:mt-1.5 md:text-[15px]">
                  {fact.value}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="mt-14 border-t border-[var(--alcohn-bronze)] bg-[var(--alcohn-ink)] px-4 py-12 text-white md:mt-20 md:px-5 md:py-16">
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2 xl:items-end xl:gap-10">
          <h2 className="max-w-[18ch] text-[1.85rem] font-semibold leading-[1.08] tracking-[-0.025em] md:text-[2.5rem]">
            ¿No encontraste el motivo? Hacelo con tu logo.
          </h2>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center xl:justify-end">
            <ActionButton
              href={CUSTOM_BUY_HREF}
              variant="secondary"
              className="min-h-[48px] w-full border-white bg-white px-6 text-neutral-900 hover:bg-neutral-100 sm:w-auto"
            >
              Subir logo y ver mi sello
            </ActionButton>
            <Link
              href="/productos"
              className="inline-flex min-h-[44px] items-center justify-center text-sm font-semibold text-white/85 underline decoration-white/30 underline-offset-4 hover:text-white"
            >
              Ver todos los productos
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
