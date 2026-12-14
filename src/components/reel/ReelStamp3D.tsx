'use client';

import { Suspense, memo, useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows } from '@react-three/drei';
import { Bloom, EffectComposer, N8AO, ToneMapping, Vignette } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import * as THREE from 'three';
import { BLOCK_THICKNESS, RELIEF, Stamp, Studio, stampBlockSize } from '@/components/three/BronzeStamp3D';
import { buildCustomerStampDesign } from '@/components/three/CustomerStamp3D';
import type { StampForm } from '@/components/three/stampForms';
import { floatOffset, spinAngle } from './reelTimeline';

/* Misma cámara, luces y piso que el sello de la página del pedido (BronzeStamp3D). */
const TILT = 0.95;
const FLOOR_Y = -2.75;
const BG = '#0e0c0a';
/** Profundidad máxima del bloque (unidades de escena) para no tapar el título ni los logos. */
const MAX_DEPTH = 3.8;
/** Ancho máximo del bloque: los sellos anchos ocupan casi todo el ancho del video. */
const MAX_WIDTH = 5;

/**
 * Calidad del 3D. Al grabar en el servidor (WebGL por software, 2 núcleos) cada píxel cuesta:
 * el 3D se dibuja a resolución ×2 (la página se captura a ×3, así el texto sale nítido) y con
 * menos suavizado y oclusión. En vivo, la de la página del pedido.
 */
const QUALITY = {
  live: { dpr: [1, 2] as [number, number], msaa: 4, ao: 'high' as const, shadowRes: 1024, shadowMap: 2048 },
  render: { dpr: 2, msaa: 2, ao: 'medium' as const, shadowRes: 512, shadowMap: 1024 },
};

/** Mueve el sello según `t` (s). En modo grabación (`demand`) pide un cuadro cada vez que cambia. */
function Driver({ timeRef, frameKey, children }: { timeRef: MutableRefObject<number>; frameKey: number; children: React.ReactNode }) {
  const spin = useRef<THREE.Group>(null);
  const bob = useRef<THREE.Group>(null);
  const invalidate = useThree((s) => s.invalidate);
  useFrame(() => {
    const t = timeRef.current;
    if (spin.current) spin.current.rotation.y = spinAngle(t);
    if (bob.current) bob.current.position.y = floatOffset(t);
  });
  useEffect(() => {
    invalidate();
  }, [frameKey, invalidate]);
  return (
    <group ref={bob}>
      <group ref={spin}>{children}</group>
    </group>
  );
}

/** Avisa cuando la escena terminó de cargar (HDRI incluido): se monta recién al salir del Suspense. */
function Ready({ onReady }: { onReady?: () => void }) {
  useEffect(() => {
    onReady?.();
  }, [onReady]);
  return null;
}

export type ReelStamp3DProps = {
  svg: string;
  longSideMm: number | null;
  form?: StampForm;
  /** Tiempo actual del video en segundos (lo escribe quien maneja el reloj). */
  timeRef: MutableRefObject<number>;
  /** En modo grabación cambia en cada cuadro pedido; en vivo no se usa. */
  frameKey?: number;
  mode: 'live' | 'render';
  onReady?: () => void;
};

function ReelStamp3D({ svg, longSideMm, form = 'placa', timeRef, frameKey = 0, mode, onReady }: ReelStamp3DProps) {
  const design = useMemo(() => buildCustomerStampDesign(svg, longSideMm, form, { stripBack: true }), [svg, longSideMm, form]);
  const block = stampBlockSize(design);
  // Entra en el hueco entre el título y los logos: tope por ancho y también por profundidad (lo que
  // se ve de alto, inclinado hacia cámara). El giro es sobre el eje vertical: el alto no cambia.
  const fit = block ? Math.min(MAX_WIDTH / block.width, MAX_DEPTH / block.depth) : 1;
  const centerY = (RELIEF - BLOCK_THICKNESS) / 2;
  const q = QUALITY[mode];

  return (
    <div style={{ width: '100%', height: '100%', background: BG }}>
      <Canvas
        frameloop={mode === 'render' ? 'demand' : 'always'}
        shadows="soft"
        dpr={q.dpr}
        camera={{ position: [0, 1.3, 14.5], fov: 28 }}
        onCreated={({ camera }) => camera.lookAt(0, -0.25, 0)}
        gl={{
          antialias: false,
          toneMapping: THREE.NoToneMapping,
          preserveDrawingBuffer: mode === 'render',
          // Al grabar en el servidor (WebGL por software, SwiftShader) Chrome niega el contexto
          // si se pide 'high-performance', que es lo que pide R3F por defecto.
          powerPreference: mode === 'render' ? 'default' : 'high-performance',
        }}
      >
        <Suspense fallback={null}>
          <Studio lighting="hdri-08" background="dark" shadowMapSize={q.shadowMap} />
          <Driver timeRef={timeRef} frameKey={frameKey}>
            <group rotation={[TILT, 0, 0]} scale={fit}>
              <group position={[0, -centerY, 0]}>
                <Stamp design={design} />
              </group>
            </group>
          </Driver>
          <mesh rotation-x={-Math.PI / 2} position={[0, FLOOR_Y, 0]}>
            <planeGeometry args={[60, 60]} />
            <meshStandardMaterial color="#1a1714" roughness={0.95} metalness={0} />
          </mesh>
          <ContactShadows
            position={[0, FLOOR_Y + 0.002, 0]}
            opacity={0.85}
            scale={9}
            blur={2.4}
            far={4}
            resolution={q.shadowRes}
            color="#000"
          />
          <EffectComposer multisampling={q.msaa} enableNormalPass={false}>
            <N8AO aoRadius={0.3} intensity={2.2} distanceFalloff={0.5} quality={q.ao} />
            <Bloom mipmapBlur luminanceThreshold={0.92} luminanceSmoothing={0.2} intensity={0.35} />
            <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
            <Vignette offset={0.3} darkness={0.6} />
          </EffectComposer>
          <Ready onReady={onReady} />
        </Suspense>
      </Canvas>
    </div>
  );
}

/**
 * Memo: al grabar, el texto cambia entre la versión A y la B sobre el mismo cuadro sin que el
 * 3D se vuelva a dibujar (sus props no cambian).
 */
export default memo(ReelStamp3D);
