'use client';

import { trackEvent } from '@/lib/analytics/client';
import { pushGtmEvent } from '@/lib/analytics/gtm';
import { config } from '@/lib/config';

const MESSAGE = 'Hola! Quiero un sello de bronce para marcar otro material: ';

/** Última celda de la fila de materiales: lleva a WhatsApp para consultar por otro material. */
export default function OtherMaterialTile({ className = '' }: { className?: string }) {
  const href = `https://wa.me/${config.whatsapp.number}?text=${encodeURIComponent(MESSAGE)}`;

  return (
    <li className={className}>
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => {
          pushGtmEvent('click_whatsapp', { ubicacion: 'productos_otro_material', market: 'ar' });
          void trackEvent('whatsapp_click', { metadata: { ubicacion: 'productos_otro_material' } });
        }}
        className="group flex h-full flex-col justify-between bg-[var(--alcohn-ink)] p-4 text-white focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-white md:p-5"
      >
        <p className="text-[10px] uppercase tracking-[0.14em] text-white/55 md:text-[10.5px]">Otro material</p>
        <div>
          <p className="text-[16px] font-semibold leading-snug tracking-[-0.01em] md:text-[18px]">
            ¿No ves el tuyo? Escribinos y lo vemos juntos.
          </p>
          <p className="mt-4 inline-flex items-center gap-2 text-[11.5px] font-semibold uppercase tracking-[0.08em]">
            Escribinos por WhatsApp
            <span aria-hidden className="transition-transform group-hover:translate-x-1 motion-reduce:transition-none">
              →
            </span>
          </p>
        </div>
      </a>
    </li>
  );
}
