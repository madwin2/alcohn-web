'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';

interface PanelSheetProps {
  open: boolean;
  title: string;
  onClose: () => void;
  /**
   * Reemplaza la barra superior (título + cerrar). Quien la arma tiene que incluir
   * `<SheetCloseButton />` donde corresponda.
   */
  top?: ReactNode;
  children: ReactNode;
  id?: string;
  /** `top`: se abre encima de otra hoja (ej. medida desde la información). */
  layer?: 'base' | 'top';
}

export function SheetCloseButton({ onClose, className = '' }: { onClose: () => void; className?: string }) {
  return (
    <button
      type="button"
      data-sheet-close
      onClick={onClose}
      aria-label="Cerrar"
      className={`group flex h-10 w-10 shrink-0 items-center justify-center border border-neutral-300 text-neutral-700 transition-colors duration-200 hover:border-neutral-950 hover:bg-neutral-950 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 focus-visible:ring-offset-2 ${className}`}
    >
      <svg aria-hidden viewBox="0 0 20 20" className="h-3.5 w-3.5 transition-transform duration-300 group-hover:rotate-90" fill="none" stroke="currentColor" strokeWidth={1.8}>
        <path d="M5 5l10 10M15 5L5 15" strokeLinecap="round" />
      </svg>
    </button>
  );
}

/**
 * Hoja que sube desde abajo y tapa el panel de compra de la ficha (en desktop se posiciona contra el panel
 * fijo, así el panel nunca crece; en celular ocupa toda la pantalla).
 */
export default function PanelSheet({ open, title, onClose, top, children, id, layer = 'base' }: PanelSheetProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    dialogRef.current?.querySelector<HTMLButtonElement>('[data-sheet-close]')?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          ref={dialogRef}
          id={id}
          role="dialog"
          aria-modal="true"
          aria-label={title}
          initial={{ y: '100%' }}
          animate={{ y: 0, transition: { duration: 0.55, ease: [0.32, 0.72, 0, 1] } }}
          exit={{ y: '100%', transition: { duration: 0.45, ease: [0.32, 0.72, 0, 1] } }}
          className={`fixed inset-0 flex flex-col bg-[#f7f7f5] xl:absolute ${
            layer === 'top' ? 'z-[80] xl:z-40' : 'z-[70] xl:z-30'
          }`}
        >
          {top ?? (
            <div className="flex shrink-0 items-center justify-between gap-4 border-b border-neutral-200 px-5 py-3 sm:px-8 sm:py-4 xl:px-[clamp(2rem,3.5vw,4rem)] xl:py-5">
              <p className="text-[17px] font-semibold tracking-tight text-neutral-950">{title}</p>
              <SheetCloseButton onClose={onClose} />
            </div>
          )}
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4 sm:px-8 sm:py-6 xl:px-[clamp(2rem,3.5vw,4rem)] xl:py-8">
            {children}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
