import * as THREE from 'three';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';
import { ALCOHN_LOGO_PATH } from '@/lib/brand/alcohnLogoPath';
import { stripHiddenSvg } from './svgVisible';

export type LogoShapes = {
  shapes: THREE.Shape[];
  /** Ancho y alto del diseño, ya escalado. */
  width: number;
  height: number;
};

export type SvgShapeOptions = {
  /** Lado más largo del diseño, en unidades de escena (escala uniforme). */
  longSide: number;
  /** Con `yUp` el eje Y va hacia arriba; si no, queda como en el SVG (hacia abajo). */
  yUp?: boolean;
  /** Espeja en X (la cara de un sello lleva el diseño al revés para que marque al derecho). */
  mirror?: boolean;
};

/**
 * Formas rellenas de un SVG (cualquier cantidad de paths), centradas en el origen y
 * escaladas para que el lado más largo mida `longSide`. Ignora paths sin relleno
 * (`fill="none"`) y capas ocultas: en los vectores de fabricación solo cuenta lo que se fresa.
 * Devuelve `null` si el SVG no tiene ninguna forma utilizable.
 */
export function createSvgShapes(svgText: string, { longSide, yUp = true, mirror = false }: SvgShapeOptions): LogoShapes | null {
  let data: ReturnType<SVGLoader['parse']>;
  try {
    data = new SVGLoader().parse(stripHiddenSvg(svgText));
  } catch {
    return null;
  }
  const raw = data.paths
    .filter((p) => {
      const style = p.userData?.style as { fill?: string; visibility?: string } | undefined;
      if (style?.visibility === 'hidden' || style?.visibility === 'collapse') return false;
      return style?.fill !== 'none' && style?.fill !== 'transparent';
    })
    .flatMap((p) => SVGLoader.createShapes(p));
  if (raw.length === 0) return null;

  const box = new THREE.Box2();
  for (const s of raw) for (const pt of s.getPoints(8)) box.expandByPoint(pt);
  const size = box.getSize(new THREE.Vector2());
  if (!(size.x > 0 && size.y > 0)) return null;
  const center = box.getCenter(new THREE.Vector2());
  const k = longSide / Math.max(size.x, size.y);

  const sx = mirror ? -k : k;
  const sy = yUp ? -k : k; // SVG tiene Y hacia abajo
  const map = (v: THREE.Vector2) => new THREE.Vector2((v.x - center.x) * sx, (v.y - center.y) * sy);
  // El sentido de giro de los contornos cambia al espejar; ExtrudeGeometry lo corrige solo.
  const toPath = <T extends THREE.Path>(src: THREE.Path, dst: T) => {
    dst.setFromPoints(src.getPoints(8).map(map));
    return dst;
  };
  const shapes = raw.map((s) => {
    const out = toPath(s, new THREE.Shape());
    out.holes = s.holes.map((h) => toPath(h, new THREE.Path()));
    return out;
  });

  return { shapes, width: size.x * k, height: size.y * k };
}

/**
 * Formas del logo de Alcohn centradas en el origen, escaladas para que el ancho
 * del diseño sea `width`. Con `yUp` el eje Y va hacia arriba; si no, queda como en
 * el SVG (hacia abajo), que es lo que necesita una extrusión girada hacia +Y.
 */
export function createAlcohnLogoShapes(width: number, yUp = true): LogoShapes {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg"><path fill-rule="evenodd" d="${ALCOHN_LOGO_PATH}"/></svg>`;
  const data = new SVGLoader().parse(svg);
  const raw = data.paths.flatMap((p) => SVGLoader.createShapes(p));

  const box = new THREE.Box2();
  for (const s of raw) for (const pt of s.getPoints(8)) box.expandByPoint(pt);
  const size = box.getSize(new THREE.Vector2());
  const center = box.getCenter(new THREE.Vector2());
  const k = width / size.x;

  const sy = yUp ? -k : k; // SVG tiene Y hacia abajo
  const map = (v: THREE.Vector2) => new THREE.Vector2((v.x - center.x) * k, (v.y - center.y) * sy);
  const toPath = <T extends THREE.Path>(src: THREE.Path, dst: T) => {
    dst.setFromPoints(src.getPoints(8).map(map));
    return dst;
  };
  const shapes = raw.map((s) => {
    const out = toPath(s, new THREE.Shape());
    out.holes = s.holes.map((h) => toPath(h, new THREE.Path()));
    return out;
  });

  return { shapes, width, height: size.y * k };
}
