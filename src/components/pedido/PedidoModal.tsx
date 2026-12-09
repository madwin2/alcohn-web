'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/**
 * Cartel de la página del pedido: centrado en compu, hoja desde abajo en celular.
 * Esc y el fondo lo cierran (salvo `busy`), bloquea el scroll de atrás y devuelve el foco.
 */
export default function PedidoModal({
  open,
  onClose,
  labelledBy,
  busy = false,
  size = 'sm',
  children,
}: {
  open: boolean;
  onClose: () => void;
  labelledBy: string;
  busy?: boolean;
  size?: 'sm' | 'lg';
  children: ReactNode;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const busyRef = useRef(busy);
  busyRef.current = busy;

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const t = window.setTimeout(() => {
      // El foco va al panel (el lector de pantalla lee el título) sin marcar ningún botón.
      panelRef.current?.focus({ preventScroll: true });
    }, 30);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busyRef.current) onClose();
      if (e.key !== 'Tab' || !panelRef.current) return;
      const els = Array.from(
        panelRef.current.querySelectorAll<HTMLElement>('button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex="-1"])')
      );
      if (els.length === 0) return;
      const first = els[0];
      const last = els[els.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      previous?.focus?.();
    };
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;
  return createPortal(
    <div className="fixed inset-0 z-[120] flex items-end justify-center sm:items-center sm:p-6">
      <button
        type="button"
        aria-label="Cerrar"
        tabIndex={-1}
        onClick={() => !busyRef.current && onClose()}
        className="absolute inset-0 bg-black/60 backdrop-blur-[2px]"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        tabIndex={-1}
        className={`relative max-h-[92dvh] w-full overflow-y-auto overflow-x-hidden overscroll-contain bg-[var(--alcohn-paper)] text-neutral-950 shadow-2xl outline-none ${
          size === 'lg' ? 'sm:max-w-4xl' : 'sm:max-w-md'
        }`}
      >
        {children}
      </div>
    </div>,
    document.body
  );
}
