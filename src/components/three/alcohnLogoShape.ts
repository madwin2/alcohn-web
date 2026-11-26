import * as THREE from 'three';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';
import { ALCOHN_LOGO_PATH } from '@/lib/brand/alcohnLogoPath';

export type LogoShapes = {
  shapes: THREE.Shape[];
  /** Ancho y alto del diseño, ya escalado. */
  width: number;
  height: number;
};

/**
 * Formas del logo centradas en el origen, escaladas para que el ancho del
 * diseño sea `width`. Con `yUp` el eje Y va hacia arriba; si no, queda como en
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
