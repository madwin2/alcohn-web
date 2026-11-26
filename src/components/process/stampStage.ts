/**
 * Estado que la historia del proceso le pasa a la escena 3D del sello en cada cuadro
 * (un objeto mutable, fuera de React, para no re-renderizar con el scroll).
 */
export type StampStage = {
  /** 0–1: avance de la etapa del sello (apoyado → se levanta → flota). */
  q: number;
  /** Centro y ancho, en píxeles del escenario, del bloque al terminar el mecanizado. */
  x: number;
  y: number;
  width: number;
  /** La escena tiene que dibujar (si no, queda quieta para no gastar batería). */
  active: boolean;
  /** Se puede girar arrastrando con el mouse. */
  draggable: boolean;
  /** Movimiento reducido: sin flotar. */
  still: boolean;
  /** Ya lo arrastraron una vez: la señal de arrastre se va. */
  dragged: boolean;
  /** Presión sobre el cuero: escala del sello para que su logo mida lo mismo que la marca, y el
   *  corrimiento (px) del centro del sello al centro de la marca. */
  pressScale: number;
  pressX: number;
  pressY: number;
  /** La escena 3D se suscribe acá para enterarse cuando `active` cambia. */
  onActiveChange?: (active: boolean) => void;
};

export const createStampStage = (): StampStage => ({
  q: 0,
  x: 0,
  y: 0,
  width: 400,
  active: false,
  draggable: false,
  still: false,
  dragged: false,
  pressScale: 0.5,
  pressX: 0,
  pressY: 0,
});

/**
 * Tramos de la etapa del sello (en `q`, 0–1):
 * vivo (sigue al cursor, se arrastra) → se da vuelta (la cara del relieve hacia abajo) mientras
 * aparecen el mat y el cuero → se achica hasta que su logo coincide con la marca del cuero
 * (presiona) → sale por un costado y deja la marca a la vista.
 */
export const STAMP_Q = {
  /** El 2D plano termina de irse en q ≈ 0,21: recién ahí el sello sigue al cursor y se arrastra. */
  alive: [0.21, 0.28] as const,
  drag: [0.22, 0.44] as const,
  flip: [0.46, 0.6] as const,
  mat: [0.52, 0.66] as const,
  press: [0.66, 0.8] as const,
  leave: [0.83, 0.98] as const,
};
