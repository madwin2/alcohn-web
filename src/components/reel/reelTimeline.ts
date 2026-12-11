/**
 * Tiempos del video del sello (9:16, para Reels): todo sale de `t` en segundos, así se puede
 * reproducir en vivo o grabar cuadro por cuadro y queda exactamente igual.
 *
 * 0 – 2,8 s  entra el texto (arriba, logos y la línea de abajo, escalonados)
 * 2,8 – 6 s  el sello da una vuelta completa
 * 6 – 8 s    queda quieto de frente; el loop vuelve a empezar
 */

export const REEL_FPS = 30;
export const REEL_DURATION_S = 8;
export const REEL_FRAMES = REEL_FPS * REEL_DURATION_S;

/** Tamaño de diseño (CSS px). Se graba con escala 3: 1080 × 1920. */
export const REEL_WIDTH = 360;
export const REEL_HEIGHT = 640;

const TEXT_IN_S = 0.7;
/** Retraso de entrada de cada bloque de texto. */
export const TEXT_DELAYS = { pre: 0.3, big: 0.6, logos: 1.6, bottom: 2.1 } as const;

const SPIN_AT_S = TEXT_DELAYS.bottom + TEXT_IN_S; // apenas termina de entrar el texto
const SPIN_LEN_S = 3.2;

/** Curva de salida suave (≈ cubic-bezier(.2,.7,.2,1)). */
function easeOutCubic(x: number) {
  return 1 - Math.pow(1 - x, 3);
}

function easeInOutCubic(x: number) {
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

const clamp01 = (x: number) => Math.min(Math.max(x, 0), 1);

/** Opacidad y desplazamiento (px) de un bloque de texto que entra a los `delay` s. */
export function textIn(t: number, delay: number): { opacity: number; y: number } {
  const p = easeOutCubic(clamp01((t - delay) / TEXT_IN_S));
  return { opacity: p, y: 10 * (1 - p) };
}

/** Giro del sello (radianes) alrededor del eje vertical. */
export function spinAngle(t: number): number {
  return easeInOutCubic(clamp01((t - SPIN_AT_S) / SPIN_LEN_S)) * Math.PI * 2;
}

/** Vaivén suave de flotación (unidades de escena), periódico en el loop: empalma sin saltos. */
export function floatOffset(t: number): number {
  return Math.sin((t / REEL_DURATION_S) * Math.PI * 2 * 2) * 0.06;
}
