import { matCell } from './processMat';

/*
 * Retícula única del escenario de la historia del proceso (todas las etapas, del papel al mat).
 *
 * Método Müller-Brockmann adaptado a una pantalla de alto fijo:
 * - Márgenes laterales de 20 px, los mismos de toda la home (hero, header y secciones): la col 1
 *   empieza a 20 px del borde y la col 33 termina a 20 px del otro.
 * - Desktop: 32 módulos cuadrados entre márgenes (módulo = (ancho − 40) / 32, la celda del mat),
 *   anclados al centro del escenario: el objeto de cada etapa cae sobre una intersección.
 * - Zonas: texto 8 · medianil 2 · campo central 12 · medianil 2 · columna derecha 8.
 *   Proporción 8 : 12 : 8 (2 : 3).
 * - Línea de cuelgue: tarjetas y objeto comparten arriba y abajo (alto par de módulos, centrado).
 * - Banda superior: el título de etapa y los datos técnicos cuelgan de la primera línea de módulo.
 * Celular: un solo campo con márgenes de 16 px; el objeto arriba y la tarjeta abajo.
 */

export type Zone = { x: number; w: number };

export const MOBILE_MARGIN = 16;
/** Margen lateral de toda la home en desktop (el del hero y el header). */
export const PAGE_MARGIN = 20;

export function stageGrid(width: number, height: number) {
  const cell = matCell(width);
  const cx = width / 2;
  const cy = height / 2;
  const x0 = cx - 17 * cell; // línea 0: un módulo antes del margen (la col 1 cae en el margen)
  /** Línea vertical i (0–34) de la retícula. La 1 y la 33 son los márgenes de la página. */
  const col = (i: number) => x0 + i * cell;
  const desktop = width >= 1024;
  const left: Zone = { x: col(1), w: 8 * cell };
  const center: Zone = { x: col(11), w: 12 * cell };
  const right: Zone = { x: col(25), w: 8 * cell };
  /** Línea horizontal más cercana a `v` (las filas se cuentan desde el centro). */
  const lineY = (v: number) => cy + Math.round((v - cy) / cell) * cell;
  /** Primera línea de módulo desde arriba que deja al menos `min` px: de ahí cuelga la banda superior. */
  const topLine = (min = 12) => cy - Math.floor((cy - min) / cell) * cell;
  return { cell, cx, cy, x0, col, desktop, left, center, right, lineY, topLine };
}

export type StageGrid = ReturnType<typeof stageGrid>;
