import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import ActionButton from '@/components/ActionButton';
import CatalogHeader from '@/components/productos/CatalogHeader';
import OtherMaterialTile from '@/components/productos/OtherMaterialTile';
import ScrollRow from '@/components/productos/ScrollRow';
import { accessories, getAccessoryTransferPrice } from '@/data/accessories';
import { getStampPriceFrom, listedStampUseCases, materialInSentence } from '@/data/stampUseCases';
import { INSTALLMENTS_WITHOUT_INTEREST, TRANSFER_DISCOUNT_PERCENT } from '@/lib/installments';
import { getAbecedarioMinPrice, getCustomStampMinPrice, getStandardStampMinPrice } from '@/lib/pricing';
import { absoluteUrl, buildBreadcrumbJsonLd, createPageMetadata } from '@/lib/seo';
import { FREE_SHIPPING_MIN_STAMPS } from '@/lib/shipping/freeShipping';

/** Los precios de accesorios cambian por fecha: regenerar cada 10 minutos. */
export const revalidate = 600;

const PRODUCTOS_TITLE =
  'Sellos de bronce personalizados | Cuero, madera, pan y packaging | Alcohn';
const PRODUCTOS_DESCRIPTION =
  'Catálogo de sellos de bronce y abecedarios CNC. Cuero, madera, alimentos, cerámica y lacre. Mirá tu sello antes de pagar; sellos listos en 72 hs hábiles.';

export const metadata: Metadata = createPageMetadata({
  title: PRODUCTOS_TITLE,
  description: PRODUCTOS_DESCRIPTION,
  path: '/productos',
});

const CUSTOM_BUY_HREF = '/buy?mode=custom';

type Tile = {
  href: string;
  image: string;
  alt: string;
  label: string;
  title: string;
  detail: string;
  price: number;
  /** Los abecedarios se publican con precio con tarjeta; el resto, por transferencia. */
  priceIsCard?: boolean;
  /** Fotos de producto recortado (fondo claro): se muestran enteras, sin recortar. */
  contain?: boolean;
};

const useCases = listedStampUseCases();

const materialTiles: Tile[] = useCases.map((useCase) => ({
  href: `/sellos/${useCase.slug}`,
  image: useCase.heroImage,
  alt: useCase.heroAlt,
  label: useCase.oficio,
  title: `Sello para ${materialInSentence(useCase.material)}`,
  detail: 'Con tu logo, en bronce',
  price: getStampPriceFrom(useCase.buyMaterial),
}));

const tallerTiles: Tile[] = [
  {
    href: '/sellos/estandar',
    image: '/images/sello/sello-estandar-bronce.webp',
    alt: 'Sellos estándar de bronce con diseños listos',
    label: 'Diseños listos',
    title: 'Sellos estándar',
    detail: 'Elegís el motivo y la medida',
    price: getStandardStampMinPrice(),
  },
  {
    href: '/abecedarios',
    image: '/images/abecedario/abecedario.webp',
    alt: 'Abecedario de bronce con letras y números',
    label: 'Letras y números',
    title: 'Abecedarios',
    detail: 'Para textos, series y fechas',
    price: getAbecedarioMinPrice(),
    priceIsCard: true,
  },
  ...accessories.map((accessory) => ({
    href: `/accesorios/${accessory.slug}`,
    image: accessory.image,
    alt: accessory.title,
    label: 'Accesorio',
    title: accessory.title,
    detail: 'Complemento de taller',
    get price() {
      return getAccessoryTransferPrice(accessory);
    },
    contain: true,
  })),
];

const collectionPageJsonLd = {
  '@context': 'https://schema.org',
  '@type': 'CollectionPage',
  name: PRODUCTOS_TITLE,
  description: PRODUCTOS_DESCRIPTION,
  url: absoluteUrl('/productos'),
  mainEntity: {
    '@type': 'ItemList',
    itemListElement: [...materialTiles, ...tallerTiles].map((tile, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      url: absoluteUrl(tile.href),
      name: tile.title,
    })),
  },
};

const breadcrumbJsonLd = buildBreadcrumbJsonLd([
  { name: 'Inicio', path: '/' },
  { name: 'Productos', path: '/productos' },
]);

function formatArs(amount: number) {
  return `$${amount.toLocaleString('es-AR')}`;
}

const TILE_WIDTH = 'w-[62vw] shrink-0 snap-start sm:w-[38vw] md:w-[29vw] lg:w-[13.75vw]';

function SectionHead({
  id,
  index,
  title,
  note,
}: {
  id: string;
  index: string;
  title: string;
  note: string;
}) {
  return (
    <div className="flex items-end justify-between gap-8 border-t border-neutral-300 px-4 pb-4 pt-5 md:px-5 md:pb-5 md:pt-6">
      <h2 id={id} className="flex scroll-mt-24 items-baseline gap-3 text-[1.25rem] font-semibold leading-tight tracking-[-0.02em] text-neutral-950 md:gap-4 md:text-[1.5rem]">
        <span aria-hidden className="font-mono text-[11px] font-normal tracking-normal text-neutral-500">{index}</span>
        {title}
      </h2>
      <p className="hidden max-w-[26rem] text-right text-[13px] leading-relaxed text-neutral-600 md:block">{note}</p>
    </div>
  );
}

function ProductTile({ tile, priority = false }: { tile: Tile; priority?: boolean }) {
  return (
    <li className={`${TILE_WIDTH} border-b border-r border-neutral-200`}>
      <Link href={tile.href} className="group flex h-full flex-col focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-neutral-900">
        <div className={`relative aspect-[4/5] overflow-hidden ${tile.contain ? 'bg-white' : 'bg-neutral-200'}`}>
          <Image
            src={tile.image}
            alt={tile.alt}
            fill
            priority={priority}
            sizes="(max-width: 640px) 62vw, (max-width: 1024px) 38vw, 14vw"
            className={`transition-transform duration-700 ease-out group-hover:scale-[1.03] motion-reduce:transition-none ${
              tile.contain ? 'object-contain p-6 lg:p-5' : 'object-cover'
            }`}
          />
        </div>
        <div className="flex flex-1 flex-col gap-0.5 px-3 pb-3.5 pt-3 md:px-4 md:pb-4">
          <p className="text-[10px] uppercase tracking-[0.14em] text-neutral-500">{tile.label}</p>
          <h3 className="text-[14px] font-semibold leading-snug tracking-[-0.01em] text-neutral-950">{tile.title}</h3>
          <p className="hidden text-[12px] leading-snug text-neutral-500 lg:block">{tile.detail}</p>
          <p className="mt-auto pt-1.5 text-[13px] text-neutral-700">
            Desde <span className="font-semibold text-neutral-950">{formatArs(tile.price)}</span>
            {tile.priceIsCard ? <span className="text-neutral-500"> · con tarjeta</span> : null}
          </p>
        </div>
      </Link>
    </li>
  );
}

const facts: Array<{ label: string; value: string }> = [
  { label: 'Material', value: 'Bronce mecanizado en CNC' },
  { label: 'Fabricación', value: '72 hs hábiles' },
  { label: 'Envío', value: `A todo el país · gratis desde ${FREE_SHIPPING_MIN_STAMPS} sellos` },
  {
    label: 'Pago',
    value: `${TRANSFER_DISCOUNT_PERCENT}% off por transferencia o ${INSTALLMENTS_WITHOUT_INTEREST} cuotas sin interés`,
  },
  { label: 'Garantía', value: 'De por vida: si falla, lo rehacemos' },
  { label: 'Logo', value: 'Lo subís al comprar o lo mandás por WhatsApp después' },
];

export default function ProductosPage() {
  const customStampMinPrice = getCustomStampMinPrice();

  return (
    <div className="min-h-screen bg-[#f7f7f5]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(collectionPageJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />

      {/*
        Primera pantalla: encabezado y fila de materiales. En desktop queda fija mientras la fila
        avanza hacia el costado; al terminar la fila, la página sigue bajando.
      */}
      <ScrollRow
        labelledBy="por-material"
        before={
          <CatalogHeader
            crumbs={[{ label: 'Inicio', href: '/' }, { label: 'Productos' }]}
            title="Sellos de bronce personalizados"
            text="Fabricamos tu sello en bronce a partir de tu logo, para marcar cuero, madera, alimentos, cerámica o packaging."
            primary={{ label: 'Subir logo y ver mi sello', href: CUSTOM_BUY_HREF }}
            secondary={{ label: 'Ver productos', href: '#por-material' }}
            priceFrom={customStampMinPrice}
          />
        }
        head={
          <SectionHead
            id="por-material"
            index="01"
            title="Con tu logo, por material"
            note="El mismo sello de bronce, preparado para cada material: profundidad, medida y kit de uso según lo que vas a marcar."
          />
        }
      >
        {materialTiles.map((tile, index) => (
          <ProductTile key={tile.href} tile={tile} priority={index < 2} />
        ))}
        <OtherMaterialTile className={`${TILE_WIDTH} border-b border-neutral-200`} />
      </ScrollRow>

      <div className="mt-12 md:mt-16">
        <ScrollRow
          labelledBy="del-taller"
          head={
            <SectionHead
              id="del-taller"
              index="02"
              title="Diseños listos y accesorios"
              note="Sin logo propio: motivos estándar y abecedarios de bronce. Y los complementos para marcar con más control."
            />
          }
        >
          {tallerTiles.map((tile) => (
            <ProductTile key={tile.href} tile={tile} />
          ))}
        </ScrollRow>
        <p className="px-4 pt-3 text-[11.5px] leading-relaxed text-neutral-500 md:px-5 md:text-[12px]">
          Precios por transferencia ({TRANSFER_DISCOUNT_PERCENT}% off), salvo que se indique otra cosa. Con tarjeta,
          hasta {INSTALLMENTS_WITHOUT_INTEREST} cuotas sin interés.
        </p>
      </div>

      <section aria-labelledby="sobre-el-bronce" className="mt-14 md:mt-20">
        <div className="grid grid-cols-1 border-t border-neutral-300 xl:grid-cols-2">
          <div className="px-4 py-7 md:px-5 md:py-12 xl:border-r xl:border-neutral-300 xl:pr-[clamp(2.5rem,4vw,5rem)]">
            <p className="font-mono text-[11px] text-neutral-500">03</p>
            <h2
              id="sobre-el-bronce"
              className="mt-3 text-[1.375rem] font-semibold leading-tight tracking-[-0.02em] text-neutral-950 md:text-[1.75rem]"
            >
              ¿Qué es un sello de bronce CNC?
            </h2>
            <div className="mt-4 max-w-[40rem] space-y-4 text-[14px] leading-relaxed text-neutral-700 md:mt-5 md:text-[15px]">
              <p>
                Los <strong className="font-semibold text-neutral-900">sellos de bronce</strong> de Alcohn son matrices
                mecanizadas en CNC a partir de tu logo o diseño. El bronce retiene bien el calor, transfiere el relieve
                con precisión y aguanta miles de marcados sin perder definición. Por eso elegimos este material para
                cuero, madera, alimentos y packaging.
              </p>
              <p>
                Fabricamos <strong className="font-semibold text-neutral-900">sellos en bronce personalizados</strong>{' '}
                para cada uso: un{' '}
                <Link href="/sellos/para-madera" className="text-neutral-900 underline decoration-[var(--alcohn-bronze)] underline-offset-2">
                  sello de bronce para madera
                </Link>
                , otro para{' '}
                <Link href="/sellos/para-cuero" className="text-neutral-900 underline decoration-[var(--alcohn-bronze)] underline-offset-2">
                  cuero y calzado
                </Link>
                , o para{' '}
                <Link href="/sellos/para-packaging" className="text-neutral-900 underline decoration-[var(--alcohn-bronze)] underline-offset-2">
                  cajas y etiquetas
                </Link>
                . El mismo{' '}
                <Link href="/proceso" className="text-neutral-900 underline decoration-[var(--alcohn-bronze)] underline-offset-2">
                  proceso de fabricación
                </Link>{' '}
                aplica a todos: subís el logo, revisás la muestra y recibís el sello listo para el taller.
              </p>
              <p>
                Si buscás un proveedor de sellos de bronce en Argentina con tiempos claros y compra online, este
                catálogo reúne las opciones por material y el camino para diseñar el tuyo a medida.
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
                <dd className="mt-1 text-[13px] font-medium leading-snug text-neutral-950 md:mt-1.5 md:text-[15px]">{fact.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="mt-14 border-t border-[var(--alcohn-bronze)] bg-[var(--alcohn-ink)] px-4 py-12 text-white md:mt-20 md:px-5 md:py-16">
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2 xl:items-end xl:gap-10">
          <h2 className="max-w-[18ch] text-[1.85rem] font-semibold leading-[1.08] tracking-[-0.025em] md:text-[2.5rem]">
            Mirá cómo queda tu logo en bronce antes de pagar.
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
              href="/proceso"
              className="inline-flex min-h-[44px] items-center justify-center text-sm font-semibold text-white/85 underline decoration-white/30 underline-offset-4 hover:text-white"
            >
              Cómo lo fabricamos
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
