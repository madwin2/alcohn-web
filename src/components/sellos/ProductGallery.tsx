'use client';

import Image from 'next/image';
import type { ReactNode } from 'react';
import { motion } from 'motion/react';

const EASE = [0.22, 1, 0.36, 1] as const;

/**
 * Galería de la ficha en desktop: fotos a pantalla completa, una debajo de otra, que entran
 * con un zoom suave al aparecer.
 */
export default function ProductGallery({
  images,
}: {
  images: Array<{ key?: string; src: string; alt: string; cover?: ReactNode }>;
}) {
  return (
    <div className="hidden xl:block">
      {images.map((img, index) => (
        <div key={img.key ?? img.src} className="relative h-[calc(100vh-4rem)] overflow-hidden bg-neutral-100">
          <motion.div
            className="absolute inset-0"
            initial={index === 0 ? { scale: 1.06 } : { scale: 1.1, opacity: 0.35 }}
            {...(index === 0 ? { animate: { scale: 1 } } : { whileInView: { scale: 1, opacity: 1 } })}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 1.3, ease: EASE }}
          >
            <Image src={img.src} alt={img.alt} fill className="object-cover" sizes="50vw" priority={index === 0} />
          </motion.div>
          {img.cover}
        </div>
      ))}
    </div>
  );
}
