'use client';

import { useState } from 'react';
import Image from 'next/image';
import { SELLO_KIT_ILLUSTRATION } from '@/components/PurchaseInclusionsKitExplorer';
import type { InclusionItem } from '@/components/PurchaseInclusions';
import type { StampUsageGuide } from '@/data/stampUsageGuides';

const frame = 'relative aspect-square w-full border border-neutral-200 bg-white';

/** Qué incluye: dibujo del kit a la izquierda; al pasar por cada ítem se resalta su pieza. */
export function KitInclusionsPanel({ items }: { items: InclusionItem[] }) {
  const illustration = SELLO_KIT_ILLUSTRATION;
  const [active, setActive] = useState<number | null>(null);
  const overlay = active != null ? illustration.overlays[active] : undefined;

  return (
    <div className="grid grid-cols-1 gap-8 sm:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] sm:items-start">
      <div className="sm:sticky sm:top-0">
        <div className={frame}>
          <Image
            src={illustration.baseSrc}
            alt={illustration.alt}
            fill
            className="object-contain p-6 mix-blend-multiply"
            sizes="(max-width: 640px) 90vw, 320px"
          />
          {overlay ? (
            <Image src={overlay} alt="" aria-hidden fill className="object-contain p-6 mix-blend-multiply" sizes="320px" />
          ) : null}
        </div>
        <p className="mt-2 hidden text-[11px] text-neutral-500 sm:block">Pasá el cursor por cada ítem para ver la pieza.</p>
      </div>

      <ol className="divide-y divide-neutral-200 border-y border-neutral-200">
        {items.map((item, index) => (
          <li
            key={item.title}
            onMouseEnter={() => setActive(index)}
            onMouseLeave={() => setActive(null)}
            className={`grid grid-cols-[2rem_1fr] gap-2 py-3.5 transition-colors ${active === index ? 'bg-white' : ''}`}
          >
            <span className="pl-1 pt-px text-[11px] font-semibold tabular-nums text-neutral-400">
              {String(index + 1).padStart(2, '0')}
            </span>
            <div>
              <p className="text-[14px] font-semibold text-neutral-950">{item.title}</p>
              <p className="mt-0.5 text-[13px] leading-relaxed text-neutral-600">{item.copy}</p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Guía de uso: dibujo del método a la izquierda y los pasos a la derecha. */
export function UsageGuidePanel({ guide }: { guide: StampUsageGuide }) {
  const [index, setIndex] = useState(0);
  const method = guide.methods[index];

  return (
    <div className="grid grid-cols-1 gap-8 sm:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] sm:items-start">
      <div className={`${frame} sm:sticky sm:top-0`}>
        {method.image ? (
          <Image
            key={method.id}
            src={method.image}
            alt={method.imageAlt ?? `Ilustración de uso: ${method.label}`}
            fill
            className="object-contain p-6 mix-blend-multiply"
            sizes="(max-width: 640px) 90vw, 320px"
          />
        ) : null}
      </div>

      <div>
        {guide.methods.length > 1 ? (
          <div role="tablist" aria-label="Método de marcado" className="mb-4 flex flex-wrap gap-2">
            {guide.methods.map((item, i) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={i === index}
                onClick={() => setIndex(i)}
                className={`border px-3.5 py-2 text-[11px] font-semibold uppercase tracking-[0.12em] transition-colors ${
                  i === index
                    ? 'border-neutral-950 bg-neutral-950 text-white'
                    : 'border-neutral-300 text-neutral-700 hover:border-neutral-950'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        ) : null}

        {/* Todos los métodos van en el HTML (buscadores e IA los leen); solo se ve el elegido. */}
        {guide.methods.map((item, methodIndex) => (
          <div
            key={item.id}
            role={guide.methods.length > 1 ? 'tabpanel' : undefined}
            aria-label={item.label}
            hidden={methodIndex !== index}
            className={methodIndex === index ? 'block' : 'hidden'}
          >
            <ol className="divide-y divide-neutral-200 border-y border-neutral-200">
              {item.bullets.map((bullet, i) => (
                <li key={bullet} className="grid grid-cols-[2rem_1fr] gap-2 py-3.5">
                  <span className="pl-1 pt-px text-[11px] font-semibold tabular-nums text-neutral-400">
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  <span className="text-[14px] leading-relaxed text-neutral-800">{bullet}</span>
                </li>
              ))}
            </ol>

            {item.note ? (
              <p className="mt-4 border-l-2 border-[var(--alcohn-bronze)] bg-[rgba(184,132,79,0.06)] px-4 py-3 text-[13.5px] font-medium text-neutral-900">
                {item.note}
              </p>
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}
