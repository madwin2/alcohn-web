"use client";

import { useEffect, useRef, type ReactNode } from "react";

/** Alto del header fijo en desktop (h-16). */
const HEADER_OFFSET = 64;
const DESKTOP_QUERY = "(min-width: 1024px)";
const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

/**
 * Fila de productos en una sola línea. En desktop el bloque queda fijo mientras se scrollea y la
 * fila avanza de derecha a izquierda; cuando llega al final, la página sigue bajando. En celular
 * (o con "reducir movimiento") es una fila que se desliza con el dedo.
 *
 * Los productos llegan como `children` renderizados en el servidor: están en el HTML aunque el
 * movimiento dependa de JavaScript.
 */
export default function ScrollRow({
  head,
  before,
  labelledBy,
  children,
}: {
  head: ReactNode;
  /** Contenido que queda fijo junto con la fila (ej.: el encabezado de la página). */
  before?: ReactNode;
  labelledBy: string;
  children: ReactNode;
}) {
  const outerRef = useRef<HTMLDivElement>(null);
  const stickyRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    const outer = outerRef.current;
    const sticky = stickyRef.current;
    const track = trackRef.current;
    if (!outer || !sticky || !track) return;

    const desktop = window.matchMedia(DESKTOP_QUERY);
    const reduced = window.matchMedia(REDUCED_MOTION_QUERY);
    let distance = 0;
    let top = HEADER_OFFSET;
    let frame = 0;

    const apply = () => {
      frame = 0;
      if (distance <= 0) return;
      const scrolled = top - outer.getBoundingClientRect().top;
      const progress = Math.min(1, Math.max(0, scrolled / distance));
      track.style.transform = `translate3d(${-progress * distance}px,0,0)`;
    };

    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(apply);
    };

    const measure = () => {
      const pinned = desktop.matches && !reduced.matches;
      outer.dataset.pinned = pinned ? "true" : "false";
      track.style.transform = "";
      distance = pinned
        ? Math.max(0, track.scrollWidth - track.clientWidth)
        : 0;
      // Se fija apenas queda bajo el header; si el bloque es más alto que la pantalla, se fija
      // cuando su borde inferior llega al pie de la pantalla.
      top = pinned
        ? Math.min(HEADER_OFFSET, window.innerHeight - sticky.offsetHeight)
        : HEADER_OFFSET;
      sticky.style.top = pinned && distance > 0 ? `${top}px` : "";
      outer.style.height =
        distance > 0 ? `${sticky.offsetHeight + distance}px` : "";
      apply();
    };

    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(track);
    ro.observe(sticky);
    desktop.addEventListener("change", measure);
    reduced.addEventListener("change", measure);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", measure);

    return () => {
      ro.disconnect();
      desktop.removeEventListener("change", measure);
      reduced.removeEventListener("change", measure);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", measure);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <div ref={outerRef} className="group/row relative">
      <div ref={stickyRef} className="lg:sticky lg:top-16 lg:overflow-hidden">
        {before}
        <section aria-labelledby={labelledBy}>
          {head}
          <ul
            ref={trackRef}
            className="flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain border-t border-neutral-200 [scrollbar-width:none] group-data-[pinned=true]/row:snap-none group-data-[pinned=true]/row:overflow-visible group-data-[pinned=true]/row:will-change-transform [&::-webkit-scrollbar]:hidden"
          >
            {children}
          </ul>
        </section>
      </div>
    </div>
  );
}
