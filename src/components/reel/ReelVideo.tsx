'use client';

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import dynamic from 'next/dynamic';
import { Anton, Oswald } from 'next/font/google';
import type { StampForm } from '@/components/three/stampForms';
import { REEL_DURATION_S, REEL_HEIGHT, REEL_WIDTH, TEXT_DELAYS, textIn } from './reelTimeline';

const ReelStamp3D = dynamic(() => import('./ReelStamp3D'), { ssr: false });

const anton = Anton({ subsets: ['latin'], weight: '400', variable: '--font-reel-title' });
const oswald = Oswald({ subsets: ['latin'], weight: ['400', '500'], variable: '--font-reel-caps' });

const ALCOHN_LOGO = '/images/mail/logo-alcohn-blanco.png';
const GOLD = '#d6b27a';

/**
 * A: el que mandamos por WhatsApp (lo dice Alcohn, en tercera persona).
 * B: el que el cliente descarga desde /pedido para subir a sus redes (en primera persona).
 */
export type ReelVariant = 'whatsapp' | 'compartir';

export type ReelVideoProps = {
  variant: ReelVariant;
  /** Texto del SVG vectorizado y su URL (la URL se usa para el logo plano de abajo). */
  svg: string;
  svgUrl: string;
  longSideMm: number | null;
  form?: StampForm;
  /** Nombre de la marca para el título de A. Sin nombre: "Así va a quedar tu sello". */
  brand?: string | null;
  /** Tiempo del video (s). */
  time: number;
  mode: 'live' | 'render';
  /** Cambia en cada cuadro pedido al grabar (para que el 3D se redibuje). */
  frameKey?: number;
  onReady?: () => void;
  /** Marca las zonas que tapa Instagram (solo para revisar). */
  showSafeZones?: boolean;
};

/** Reloj en vivo para ver el video en pantalla: devuelve `t` en loop. */
export function useLiveReelClock(running = true): number {
  const [t, setT] = useState(0);
  useEffect(() => {
    if (!running) return;
    let raf = 0;
    const start = performance.now();
    const tick = () => {
      setT(((performance.now() - start) / 1000) % REEL_DURATION_S);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [running]);
  return t;
}

function titleSize(text: string): number {
  const n = text.length;
  if (n <= 6) return 64;
  if (n <= 9) return 56;
  if (n <= 12) return 46;
  return 38;
}

function In({ t, delay, className, style, children }: { t: number; delay: number; className?: string; style?: CSSProperties; children: ReactNode }) {
  const { opacity, y } = textIn(t, delay);
  return (
    <div className={className} style={{ ...style, opacity, transform: `translateY(${y}px)` }}>
      {children}
    </div>
  );
}

/**
 * Video 9:16 del sello del cliente: título arriba, el sello en 3D dando una vuelta y los
 * logos del cliente × Alcohn abajo. Se diseña a 360 × 640 y se graba a escala 3 (1080 × 1920),
 * con todo el texto fuera de las zonas que tapa Instagram (13 % arriba, 18 % abajo).
 */
export default function ReelVideo({
  variant,
  svg,
  svgUrl,
  longSideMm,
  form = 'placa',
  brand,
  time,
  mode,
  frameKey,
  onReady,
  showSafeZones = false,
}: ReelVideoProps) {
  const timeRef = useRef(time);
  timeRef.current = time;

  const name = (brand || '').trim();
  const pre = variant === 'whatsapp' ? (name ? 'Así va a quedar el sello de' : 'Así va a quedar') : 'Nuestro sello de bronce';
  const big: ReactNode =
    variant === 'whatsapp' ? (
      name || 'tu sello'
    ) : (
      <>
        Ya está
        <br />
        en camino
      </>
    );
  const bigSize = variant === 'whatsapp' ? titleSize(name || 'tu sello') : 52;

  return (
    <div
      className={`${anton.variable} ${oswald.variable} relative overflow-hidden`}
      style={{ width: REEL_WIDTH, height: REEL_HEIGHT, background: '#000' }}
    >
      {/* Sello 3D, con los bordes fundidos al fondo */}
      <div
        className="absolute left-0 right-0"
        style={{ top: 100, height: 470, maskImage: 'linear-gradient(to bottom, transparent 0, #000 12%, #000 58%, transparent 80%)' }}
      >
        <ReelStamp3D svg={svg} longSideMm={longSideMm} form={form} timeRef={timeRef} frameKey={frameKey} mode={mode} onReady={onReady} />
      </div>

      <div className="pointer-events-none absolute inset-0 text-white">
        {/* Arriba (dentro de la zona segura) */}
        <div className="absolute left-0 right-0 px-6 text-center" style={{ top: 96 }}>
          <In
            t={time}
            delay={TEXT_DELAYS.pre}
            className="text-[13px] font-medium uppercase tracking-[0.3em]"
            style={{ fontFamily: 'var(--font-reel-caps), sans-serif', color: GOLD }}
          >
            {pre}
          </In>
          <In t={time} delay={TEXT_DELAYS.big}>
            <h2
              className="mt-2 uppercase leading-[0.92]"
              style={{
                fontFamily: 'var(--font-reel-title), Impact, sans-serif',
                letterSpacing: '0.01em',
                fontSize: bigSize,
                textShadow: '0 2px 24px rgba(0,0,0,.6)',
              }}
            >
              {big}
            </h2>
          </In>
        </div>

        {/* Logos en colaboración */}
        <In t={time} delay={TEXT_DELAYS.logos} className="absolute left-0 right-0 flex items-center justify-center gap-4" style={{ top: 400 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={svgUrl} alt="" className="h-[22px] w-auto max-w-[140px] object-contain" style={{ filter: 'invert(1)' }} />
          <span className="text-lg font-light text-white/60">×</span>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={ALCOHN_LOGO} alt="Alcohn" className="h-[22px] w-auto" />
        </In>

        {/* Abajo, por encima de la zona que tapa Instagram */}
        <In t={time} delay={TEXT_DELAYS.bottom} className="absolute left-0 right-0 text-center" style={{ top: 440 }}>
          <div className="text-[13px] font-medium text-white/85">Mecanizado en bronce</div>
          <div className="mt-0.5 font-mono text-[10px] uppercase tracking-[0.18em] text-white/50">Hecho en Argentina · alcohnsellos.com</div>
        </In>
      </div>

      {showSafeZones && (
        <>
          <div className="pointer-events-none absolute left-0 right-0 top-0 border-b border-dashed border-red-400 bg-red-500/25" style={{ height: '13%' }} />
          <div className="pointer-events-none absolute bottom-0 left-0 right-0 border-t border-dashed border-red-400 bg-red-500/25" style={{ height: '18%' }} />
          <div className="pointer-events-none absolute right-0 border-l border-dashed border-red-400 bg-red-500/25" style={{ top: '45%', bottom: '18%', width: '14%' }} />
        </>
      )}
    </div>
  );
}
