'use client';

import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { COLLECTION_LABELS, type CollectionType, type StandardDesign } from '@/lib/catalog';
import { getSizeLabel } from '@/data/standardStamps';

/**
 * Cuadrícula clásica de sellos estándar con filtro por colección. Arranca en "Todos", así el HTML
 * del servidor trae todos los diseños; el filtro solo oculta en el cliente.
 */
export default function StandardCatalogGrid({
  designs,
  collections,
}: {
  designs: StandardDesign[];
  collections: CollectionType[];
}) {
  const [selected, setSelected] = useState<CollectionType>('todos');
  const visible = selected === 'todos' ? designs : designs.filter((d) => d.collection === selected);
  const countFor = (c: CollectionType) =>
    c === 'todos' ? designs.length : designs.filter((d) => d.collection === c).length;

  return (
    <>
      <div className="flex flex-col gap-3 border-t border-neutral-300 px-4 pb-4 pt-5 md:flex-row md:items-end md:justify-between md:gap-8 md:px-5 md:pb-5 md:pt-6">
        <h2
          id="catalogo-estandar"
          className="flex scroll-mt-24 items-baseline gap-3 text-[1.25rem] font-semibold leading-tight tracking-[-0.02em] text-neutral-950 md:gap-4 md:text-[1.5rem]"
        >
          <span aria-hidden className="font-mono text-[11px] font-normal tracking-normal text-neutral-500">
            01
          </span>
          Diseños
        </h2>
        <div role="group" aria-label="Filtrar por colección" className="-mx-1 flex flex-wrap gap-x-1 gap-y-1">
          {collections.map((collection) => {
            const active = collection === selected;
            return (
              <button
                key={collection}
                type="button"
                aria-pressed={active}
                onClick={() => setSelected(collection)}
                className={`inline-flex min-h-[40px] items-center gap-1.5 px-2.5 text-[11px] uppercase tracking-[0.14em] transition-colors md:min-h-[32px] ${
                  active
                    ? 'text-neutral-950 underline decoration-neutral-950 decoration-[1.5px] underline-offset-[6px]'
                    : 'text-neutral-500 hover:text-neutral-900'
                }`}
              >
                {COLLECTION_LABELS[collection]}
                <span className="font-mono text-[10px] tracking-normal text-neutral-400">{countFor(collection)}</span>
              </button>
            );
          })}
        </div>
      </div>

      <ul className="grid grid-cols-2 border-t border-neutral-200 md:grid-cols-3 xl:grid-cols-4">
        {visible.map((design, index) => {
          const sizes = design.sizes;
          const smallest = sizes[0];
          const largest = sizes[sizes.length - 1];
          return (
            <li key={design.slug} className="border-b border-r border-neutral-200">
              <Link
                href={`/sellos/estandar/${design.slug}`}
                className="group flex h-full flex-col focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-neutral-900"
              >
                <div className="relative aspect-square overflow-hidden bg-white">
                  <Image
                    src={design.image}
                    alt={`Sello de bronce ${design.title}`}
                    fill
                    priority={index < 4}
                    sizes="(max-width: 768px) 50vw, (max-width: 1280px) 33vw, 25vw"
                    className="object-cover transition-opacity duration-500 group-hover:opacity-0 motion-reduce:transition-none"
                  />
                  {design.hoverImage ? (
                    <Image
                      src={design.hoverImage}
                      alt=""
                      aria-hidden
                      fill
                      sizes="(max-width: 768px) 50vw, (max-width: 1280px) 33vw, 25vw"
                      className="object-cover opacity-0 transition-opacity duration-500 group-hover:opacity-100 motion-reduce:transition-none"
                    />
                  ) : null}
                </div>
                <div className="flex flex-1 flex-col gap-0.5 px-3 pb-4 pt-3 md:px-5 md:pb-5 md:pt-4">
                  <p className="text-[10px] uppercase tracking-[0.14em] text-neutral-500">
                    {COLLECTION_LABELS[design.collection]}
                  </p>
                  <h3 className="text-[14.5px] font-semibold leading-snug tracking-[-0.01em] text-neutral-950 md:text-[16px]">
                    {design.title}
                  </h3>
                  {smallest && largest ? (
                    <p className="hidden text-[12.5px] leading-snug text-neutral-500 sm:block">
                      {sizes.length} {sizes.length === 1 ? 'medida' : 'medidas'} · {getSizeLabel(smallest).toLowerCase()}
                      {sizes.length > 1 ? ` a ${getSizeLabel(largest).toLowerCase()}` : ''}
                    </p>
                  ) : null}
                  <p className="mt-auto pt-2 text-[13px] text-neutral-700 md:text-sm">
                    Desde <span className="font-semibold text-neutral-950">${design.startingPrice.toLocaleString('es-AR')}</span>
                  </p>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}
