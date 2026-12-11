'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import ReelVideo, { type ReelVariant } from '@/components/reel/ReelVideo';
import { REEL_DURATION_S, REEL_FPS, REEL_FRAMES, REEL_HEIGHT, REEL_WIDTH } from '@/components/reel/reelTimeline';
import type { StampForm } from '@/components/three/stampForms';

type ReelApi = {
  ready: boolean;
  error: string | null;
  fps: number;
  frames: number;
  durationS: number;
  width: number;
  height: number;
  /**
   * Deja la escena en el cuadro `n` (y, si se pasa, con el texto de esa versión) y resuelve
   * cuando ya está dibujado. Cambiar solo la versión no vuelve a dibujar el 3D.
   */
  setFrame: (n: number, variant?: ReelVariant) => Promise<void>;
};

declare global {
  interface Window {
    __reel?: ReelApi;
  }
}

const nextPaint = () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));

/**
 * Escena del video para grabar: tapa todo el sitio (header, botones flotantes) y queda en
 * la esquina de arriba a la izquierda, a 360 × 640. El generador la recorta y la captura.
 */
export default function ReelRenderStage({
  variant,
  svgUrl,
  longSideMm,
  form,
  brand,
}: {
  variant: ReelVariant;
  svgUrl: string;
  longSideMm: number | null;
  form: StampForm;
  brand: string | null;
}) {
  const [svg, setSvg] = useState<string | null>(null);
  const [frame, setFrameState] = useState(0);
  const [shownVariant, setShownVariant] = useState<ReelVariant>(variant);
  const current = useRef({ frame: 0, variant });
  const [sceneReady, setSceneReady] = useState(false);
  const pending = useRef<(() => void) | null>(null);

  useEffect(() => {
    fetch(svgUrl)
      .then((r) => (r.ok ? r.text() : Promise.reject(new Error(`vector ${r.status}`))))
      .then(setSvg)
      .catch((e: Error) => {
        window.__reel = { ...(window.__reel as ReelApi), ready: false, error: e.message };
      });
  }, [svgUrl]);

  const markReady = useCallback(() => setSceneReady(true), []);

  // Cada cuadro pedido: después de que React y el 3D lo dibujan, se avisa.
  useEffect(() => {
    if (!pending.current) return;
    const done = pending.current;
    pending.current = null;
    nextPaint().then(done);
  }, [frame, shownVariant]);

  useEffect(() => {
    const api: ReelApi = {
      ready: false,
      error: null,
      fps: REEL_FPS,
      frames: REEL_FRAMES,
      durationS: REEL_DURATION_S,
      width: REEL_WIDTH,
      height: REEL_HEIGHT,
      setFrame: (n: number, v?: ReelVariant) =>
        new Promise<void>((resolve) => {
          const next = { frame: n, variant: v ?? current.current.variant };
          if (next.frame === current.current.frame && next.variant === current.current.variant) {
            // Nada cambia: no hay render nuevo, igual se espera un cuadro de pantalla.
            nextPaint().then(resolve);
            return;
          }
          current.current = next;
          pending.current = resolve;
          setFrameState(next.frame);
          setShownVariant(next.variant);
        }),
    };
    window.__reel = api;
  }, []);

  useEffect(() => {
    if (!sceneReady || !window.__reel) return;
    // Fuentes e imágenes cargadas y un par de cuadros para que el 3D asiente sombras y reflejos.
    Promise.all([document.fonts.ready, ...Array.from(document.images).map((img) => img.decode().catch(() => undefined))])
      .then(nextPaint)
      .then(nextPaint)
      .then(() => {
        if (window.__reel) window.__reel.ready = true;
      });
  }, [sceneReady]);

  return (
    <div id="reel-stage" style={{ position: 'fixed', left: 0, top: 0, zIndex: 2147483647, width: REEL_WIDTH, height: REEL_HEIGHT }}>
      {svg && (
        <ReelVideo
          variant={shownVariant}
          svg={svg}
          svgUrl={svgUrl}
          longSideMm={longSideMm}
          form={form}
          brand={brand}
          time={frame / REEL_FPS}
          frameKey={frame}
          mode="render"
          onReady={markReady}
        />
      )}
    </div>
  );
}
