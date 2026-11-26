import { ALCOHN_LOGO_PATH } from '@/lib/brand/alcohnLogoPath';

/**
 * Isologo Alcohn en SVG inline, recortado al dibujo.
 * Usa `currentColor`: el color se controla con la clase de texto.
 */
export function AlcohnIsologo({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="92.01 58.2 71.01 53.7" fill="currentColor" className={className} aria-hidden="true">
      <path d={ALCOHN_LOGO_PATH} />
    </svg>
  );
}
