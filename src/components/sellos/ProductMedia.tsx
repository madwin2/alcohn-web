'use client';

import type { ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import MobileOverlayCarousel from '@/components/MobileOverlayCarousel';
import ProductGallery from '@/components/sellos/ProductGallery';
import { useProductPurchase } from '@/components/sellos/productPurchaseContext';
import { config } from '@/lib/config';

type MediaImage = { key?: string; src: string; alt: string; cover?: ReactNode };

function MuestraCover({ children }: { children: ReactNode }) {
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-5 bg-[#efeeea] px-8 text-center">
      {children}
    </div>
  );
}

function MuestraTag() {
  return (
    <span className="pointer-events-none absolute left-3 top-3 z-[1] bg-neutral-950 px-2.5 py-1.5 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-white xl:left-6 xl:top-6">
      Tu muestra
    </span>
  );
}

/**
 * Fotos de la ficha (carrusel en celular, columna en desktop). Cuando el cliente pide la muestra
 * gratis, va primera: mientras se genera muestra el progreso y después la foto de su logo.
 */
export default function ProductMedia({ images, materialLabel }: { images: MediaImage[]; materialLabel: string }) {
  const { muestra, logo, trackWhatsappClick } = useProductPurchase();
  const logoPreview = logo.status === 'ready' ? logo.preview : '';

  let lead: MediaImage | null = null;
  if (muestra.status === 'generating') {
    lead = {
      key: 'muestra-generando',
      src: images[0].src,
      alt: 'Generando tu muestra',
      cover: (
        <MuestraCover>
          <div className="relative flex h-24 w-24 items-center justify-center border border-neutral-300 bg-white p-3">
            {logoPreview ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={logoPreview} alt="" className="max-h-full max-w-full object-contain opacity-80" />
            ) : null}
            <span className="absolute -bottom-2 -right-2 h-6 w-6 animate-spin rounded-full border-2 border-neutral-300 border-t-neutral-950 bg-[#efeeea]" />
          </div>
          <div aria-live="polite">
            <AnimatePresence mode="wait" initial={false}>
              <motion.p
                key={muestra.message}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.3 }}
                className="text-[15px] font-semibold text-neutral-950"
              >
                {muestra.message}
              </motion.p>
            </AnimatePresence>
            <p className="mt-1 text-[13px] text-neutral-600">Tu muestra está casi lista.</p>
          </div>
        </MuestraCover>
      ),
    };
  } else if (muestra.status === 'ready') {
    lead = {
      key: `muestra-${muestra.url.length}-${muestra.url.slice(-24)}`,
      src: muestra.url,
      alt: `Muestra de tu logo grabado en ${materialLabel}`,
      cover: <MuestraTag />,
    };
  } else if (muestra.status === 'manual') {
    lead = {
      key: 'muestra-manual',
      src: images[0].src,
      alt: 'Tu muestra la armamos a mano',
      cover: (
        <MuestraCover>
          <p className="max-w-xs text-[15px] font-semibold leading-snug text-neutral-950">
            Tu logo necesita una mano nuestra: armamos la muestra a mano y te la mandamos por WhatsApp.
          </p>
          <a
            href={`https://wa.me/${config.whatsapp.number}?text=${encodeURIComponent('Hola Alcohn, subí mi logo en la web para ver la muestra.')}`}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => trackWhatsappClick('ficha_muestra_manual')}
            className="text-[13px] font-semibold text-neutral-950 underline underline-offset-4"
          >
            Escribirnos ahora
          </a>
        </MuestraCover>
      ),
    };
  }

  const all = lead ? [lead, ...images] : images;

  return (
    <>
      <div className="ficha-carousel mx-auto max-w-2xl xl:hidden">
        <MobileOverlayCarousel
          key={lead?.key ?? 'fotos'}
          showDots
          squareMedia
          items={all.map((img) => ({ key: img.key ?? img.src, image: img.src, alt: img.alt, cover: img.cover }))}
        />
      </div>
      <ProductGallery images={all} />
    </>
  );
}
