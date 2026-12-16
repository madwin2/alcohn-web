'use client';

import { useEffect, useMemo } from 'react';
import BronzeStamp3D, { type StampDesign } from './BronzeStamp3D';
import { createSvgShapes } from './alcohnLogoShape';
import type { KitAccessory } from './KitPieces';
import { contourOutline, lacreLayout, type StampForm } from './stampForms';

/** 1 unidad de escena = 10 mm (igual que el sello de Alcohn). */
const MM = 0.1;
/** Borde de bronce alrededor del diseño, como en los sellos reales (~1,75 mm por lado). */
const MARGIN_MM = 1.75;
/** Si la base no trae la medida, se dibuja como un sello de 40 mm (solo cambia la proporción del relieve). */
const FALLBACK_LONG_SIDE_MM = 36.5;
/** Lacre sin medida: un diseño que entra en el cabezal de 25 mm. */
const FALLBACK_LACRE_MM = 21;

export type CustomerStamp3DProps = {
  /** Texto del SVG vectorizado (el mismo archivo que sigue la fresa). */
  svg: string;
  /** Lado más largo del diseño, en mm. */
  longSideMm?: number | null;
  /** Forma de la pieza: placa (cuero, madera…), contorno (alimentos) o cabezal de lacre. */
  form?: StampForm;
  className?: string;
  /** Se llama si el SVG no tiene formas que se puedan dibujar (para mostrar el plano en su lugar). */
  onUnusable?: () => void;
  /** "Qué incluye": armado con varilla, mango y prisionero, más estos accesorios (ver BronzeStamp3D). */
  kit?: KitAccessory[] | null;
};

/**
 * Arma el diseño del sello del cliente para `BronzeStamp3D`: su vector en bronce, espejado
 * como en la pieza real. `stripBack` dibuja agujero y grabado también en tiras (ver StampDesign).
 */
export function buildCustomerStampDesign(
  svg: string,
  longSideMm: number | null | undefined,
  form: StampForm = 'placa',
  { stripBack = false }: { stripBack?: boolean } = {},
): StampDesign | null {
  const mm = longSideMm && longSideMm > 3 ? longSideMm : form === 'lacre' ? FALLBACK_LACRE_MM : FALLBACK_LONG_SIDE_MM;
  const longSide = mm * MM;

  if (form === 'lacre') {
    // La cara del cabezal gira al revés que la placa: Y hacia arriba.
    const logo = createSvgShapes(svg, { longSide, yUp: true, mirror: true });
    if (!logo) return null;
    const { diameter, scale } = lacreLayout(logo);
    const fitted = scale < 1 ? createSvgShapes(svg, { longSide: longSide * scale, yUp: true, mirror: true }) : logo;
    return fitted ? { logo: fitted, margin: 0, form, diameter } : null;
  }

  const logo = createSvgShapes(svg, { longSide, yUp: false, mirror: true });
  if (!logo) return null;
  if (form === 'contorno') {
    const outline = contourOutline(logo);
    if (outline) return { logo, margin: MARGIN_MM * MM, form, outline };
  }
  return { logo, margin: MARGIN_MM * MM, stripBack };
}

/**
 * El sello del cliente en 3D: su vector en bronce, espejado como en la pieza real
 * (la cara del sello lleva el diseño al revés para que la marca salga al derecho).
 */
export default function CustomerStamp3D({
  svg,
  longSideMm,
  form = 'placa',
  className,
  onUnusable,
  kit = null,
}: CustomerStamp3DProps) {
  const design = useMemo(() => buildCustomerStampDesign(svg, longSideMm, form), [svg, longSideMm, form]);

  useEffect(() => {
    if (!design) onUnusable?.();
  }, [design, onUnusable]);

  if (!design) return null;
  return (
    <BronzeStamp3D
      className={className}
      design={design}
      background="dark"
      lighting="hdri-08"
      pointerScope="element"
      kit={kit}
    />
  );
}
