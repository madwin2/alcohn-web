'use client';

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { FICHA_EASE } from '@/components/sellos/ProductPurchasePanel';
import { useProductPurchase } from '@/components/sellos/productPurchaseContext';

export type ProductInfoSection = {
  id: string;
  title: string;
  content: ReactNode;
  /** Solo en celular (en los desplegables), no en las pestañas de desktop. */
  mobileOnly?: boolean;
};

/** Lo que dura el reacomodo del panel (`--ficha-dur` en globals.css), con margen. */
const SETTLE_MS = 950;

/**
 * Envuelve el contenido principal del panel y le suma la información extra. En celular,
 * desplegables uno debajo del otro; en desktop, una fila de enlaces: al abrir uno, lo de
 * arriba se compacta en el lugar (título, precio, configurador y botones se achican) y la
 * información ocupa el espacio que queda debajo.
 */
export default function ProductInfoSections({
  sections,
  children,
}: {
  sections: ProductInfoSection[];
  children: ReactNode;
}) {
  const { pickerOpen } = useProductPurchase();
  const infoId = useId();
  const infoRef = useRef<HTMLDivElement>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  // Mientras el panel se reacomoda, el ajuste a la pantalla no tiene que recalcular el zoom.
  const [settling, setSettling] = useState(false);
  const active = sections.find((s) => s.id === openId) ?? null;
  const open = active != null;
  // Mientras se cierra, sigue mostrando la última sección abierta.
  const lastActive = useRef(active);
  if (active) lastActive.current = active;
  const shown = active ?? lastActive.current;

  const toggle = (id: string) => {
    setSettling(true);
    setOpenId((current) => (current === id ? null : id));
  };
  const close = () => setOpenId(null);

  useEffect(() => {
    if (open) return;
    const t = window.setTimeout(() => setSettling(false), SETTLE_MS);
    return () => window.clearTimeout(t);
  }, [open]);

  useEffect(() => {
    if (!open || pickerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenId(null);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, pickerOpen]);

  useEffect(() => {
    if (infoRef.current) infoRef.current.scrollTop = 0;
  }, [openId]);

  return (
    <div
      data-info={open}
      data-picker={pickerOpen}
      data-fit-freeze={open || settling}
      className="ficha flex origin-top flex-col transition-transform duration-[550ms] ease-[cubic-bezier(0.32,0.72,0,1)] xl:flex-1 xl:data-[picker=true]:data-[info=false]:scale-[0.88]"
    >
      {children}

      <div className="ficha-rise order-3 mt-8 [--i:3] xl:order-none xl:mt-0 xl:border-t xl:border-neutral-200 xl:pt-[clamp(0.5rem,1.6vh,1rem)]">
        <div className="xl:hidden">
          {sections.map((section) => (
            <details key={section.id} className={`group border-b border-neutral-200 ${section.mobileOnly ? 'md:hidden' : ''}`}>
              <summary className="flex min-h-[56px] cursor-pointer list-none items-center justify-between gap-4 text-[15px] font-semibold text-neutral-950 [&::-webkit-details-marker]:hidden">
                {/* H2 real: estructura la ficha para buscadores e IA (el contenido ya está en el HTML). */}
                <h2 className="text-[15px] font-semibold">{section.title}</h2>
                <span aria-hidden className="text-xl font-normal text-neutral-500 transition-transform duration-200 group-open:rotate-45">
                  +
                </span>
              </summary>
              <div className="pb-6 text-[14.5px] leading-relaxed text-neutral-700">{section.content}</div>
            </details>
          ))}
        </div>

        <nav aria-label="Más información" className="hidden items-center gap-x-7 xl:flex">
          {sections.filter((section) => !section.mobileOnly).map((section) => {
            const selected = section.id === openId;
            return (
              <button
                key={section.id}
                type="button"
                onClick={() => toggle(section.id)}
                aria-expanded={selected}
                aria-controls={infoId}
                data-selected={selected}
                className="ficha-tab group relative inline-flex min-h-[40px] items-center whitespace-nowrap text-[13px] font-semibold text-neutral-800 transition-colors duration-300 hover:text-neutral-950"
              >
                {section.title}
                <span aria-hidden className="ficha-tab-plus text-neutral-400 group-hover:rotate-90 group-hover:text-[var(--alcohn-bronze-dark)]">
                  +
                </span>
                <span aria-hidden className="ficha-tab-bar absolute inset-x-0 -bottom-px h-0.5 bg-neutral-950" />
              </button>
            );
          })}
          <button
            type="button"
            onClick={close}
            aria-label="Cerrar información"
            aria-hidden={!open}
            tabIndex={open ? 0 : -1}
            className="ficha-info-close group ml-auto flex h-9 w-9 shrink-0 items-center justify-center border border-neutral-300 text-neutral-700 transition-colors duration-200 hover:border-neutral-950 hover:bg-neutral-950 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 focus-visible:ring-offset-2"
          >
            <svg aria-hidden viewBox="0 0 20 20" className="h-3.5 w-3.5 transition-transform duration-300 group-hover:rotate-90" fill="none" stroke="currentColor" strokeWidth={1.8}>
              <path d="M5 5l10 10M15 5L5 15" strokeLinecap="round" />
            </svg>
          </button>
        </nav>
      </div>

      <div ref={infoRef} id={infoId} role="region" aria-label={shown?.title} className="ficha-info">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={shown?.id ?? 'none'}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0, transition: { duration: 0.55, ease: FICHA_EASE } }}
            exit={{ opacity: 0, transition: { duration: 0.2 } }}
            className="pb-4 pt-6 text-[14px] leading-relaxed text-neutral-700"
          >
            {shown?.content}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
