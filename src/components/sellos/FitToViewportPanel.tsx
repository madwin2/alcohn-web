'use client';

import { useEffect, useRef, type ReactNode } from 'react';

const DESKTOP_QUERY = '(min-width: 1280px)';
const MIN_ZOOM = 0.7;

/**
 * Panel fijo de la ficha (desktop): nunca scrollea por dentro. Si el contenido no entra en
 * la altura de la pantalla, lo achica con `zoom` hasta que entre. No recalcula mientras haya
 * un `[data-fit-freeze="true"]` adentro.
 */
export default function FitToViewportPanel({
  className = '',
  innerClassName = '',
  children,
}: {
  className?: string;
  innerClassName?: string;
  children: ReactNode;
}) {
  const outerRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const outer = outerRef.current;
    const inner = innerRef.current;
    if (!outer || !inner) return;
    const media = window.matchMedia(DESKTOP_QUERY);

    let fitting = false;
    const fit = () => {
      // `data-fit-freeze`: el contenido se está reacomodando a propósito; se mantiene la escala.
      if (fitting || inner.querySelector('[data-fit-freeze="true"]')) return;
      fitting = true;
      inner.style.zoom = '';
      inner.style.minHeight = '';
      if (media.matches) {
        const available = outer.clientHeight;
        // Alto real del contenido (sin el min-height que lo estira) a una escala dada.
        const heightAt = (zoom: number) => {
          inner.style.minHeight = '0px';
          inner.style.zoom = String(zoom);
          return inner.getBoundingClientRect().height;
        };
        if (heightAt(1) > available + 1) {
          // Al achicar, el texto rearma líneas: se busca la escala más grande que entra.
          let lo = MIN_ZOOM;
          let hi = 1;
          for (let i = 0; i < 8; i++) {
            const mid = (lo + hi) / 2;
            if (heightAt(mid) <= available) lo = mid;
            else hi = mid;
          }
          inner.style.zoom = String(lo);
          inner.style.minHeight = `${available / lo}px`;
        } else {
          inner.style.zoom = '';
          inner.style.minHeight = '';
        }
      }
      requestAnimationFrame(() => {
        fitting = false;
      });
    };

    fit();
    const observer = new ResizeObserver(() => fit());
    observer.observe(outer);
    observer.observe(inner);
    const freezeObserver = new MutationObserver(() => fit());
    freezeObserver.observe(inner, { subtree: true, attributes: true, attributeFilter: ['data-fit-freeze'] });
    media.addEventListener('change', fit);
    void document.fonts?.ready.then(fit);
    return () => {
      observer.disconnect();
      freezeObserver.disconnect();
      media.removeEventListener('change', fit);
    };
  }, []);

  return (
    <div ref={outerRef} className={className}>
      <div ref={innerRef} className={innerClassName}>
        {children}
      </div>
    </div>
  );
}
