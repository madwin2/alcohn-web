'use client';

import { useMemo, useRef, type ReactNode } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { RoundedBox } from '@react-three/drei';
import * as THREE from 'three';

/*
 * "Qué incluye tu pedido" en 3D: el sello armado (varilla M6 y mango de madera), el prisionero
 * para la remachadora y los accesorios del pedido, todo a escala real y armado con geometría
 * (lathe, tubos y cajas), sin descargas. 1 u = 1 cm, igual que el sello.
 *
 * Medidas aproximadas: ajustarlas acá si cambian las piezas.
 */
const ROD_VISIBLE = 9; // varilla a la vista, entre el sello y el mango
const ROD_INSIDE_HANDLE = 3.5;
const ROD_INSIDE_STAMP = 0.3; // lo que entra en el agujero roscado del sello
const HANDLE_LENGTH = 11; // mango de madera
const ROD_R = 0.3; // M6
const THREAD_DEPTH = 0.035;
const PITCH = 0.1;
const SET_SCREW_LENGTH = 0.8; // prisionero M6 × 8 mm
const STRIKE_LENGTH = 11; // mango de golpe
const HEATER_TUBE = 12; // calentador: tubo de acero
const HEATER_GRIP = 13; // calentador: empuñadura de goma
const BASE_SIDE = 8; // base de aluminio de la remachadora
const BASE_THICKNESS = 1.3;

export type KitAccessory = 'SOLDADOR' | 'MANGO_GOLPE' | 'BASE_REMACHADORA';
export const KIT_ACCESSORY_KINDS: KitAccessory[] = ['MANGO_GOLPE', 'SOLDADOR', 'BASE_REMACHADORA'];

/** Hacia dónde apuntan las piezas largas: arriba a la derecha y hacia el fondo (la punta de trabajo mira a cámara). */
const DIR = new THREE.Vector3(0.62, 0.48, -0.9).normalize();
const QUAT = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), DIR);

/* ------------------------------------------------------------------ */
/* Materiales y texturas (canvas)                                      */
/* ------------------------------------------------------------------ */

function canvasTexture(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void, srgb = false) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  draw(ctx);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Veta de la madera, a lo largo del mango. */
function woodTexture() {
  return canvasTexture(
    512,
    64,
    (ctx) => {
      ctx.fillStyle = '#8a5530';
      ctx.fillRect(0, 0, 512, 64);
      let seed = 7;
      const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      for (let i = 0; i < 140; i++) {
        const dark = rnd() < 0.6;
        ctx.fillStyle = dark ? `rgba(58,30,14,${0.18 + rnd() * 0.35})` : `rgba(196,140,90,${0.12 + rnd() * 0.22})`;
        ctx.fillRect(rnd() * 512, 0, 0.6 + rnd() * 3.2, 64);
      }
    },
    true
  );
}

/** Moleteado en diamante (relieve) del mango de golpe. */
function knurlTexture() {
  return canvasTexture(64, 64, (ctx) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 64, 64);
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 7;
    for (const [a, b] of [
      [0, 64],
      [64, 0],
    ]) {
      for (let k = -64; k <= 128; k += 32) {
        ctx.beginPath();
        ctx.moveTo(k, a);
        ctx.lineTo(k + 64, b);
        ctx.stroke();
      }
    }
  });
}

const STEEL = { color: '#c9ccd1', metalness: 1, roughness: 0.3 } as const;
const BRASS = { color: '#c79b52', metalness: 1, roughness: 0.32 } as const;

/** Puntos de un perfil (de arriba hacia abajo) listos para LatheGeometry (normales hacia afuera). */
function lathe(profile: [number, number][], segments: number) {
  return new THREE.LatheGeometry(
    profile.map(([r, y]) => new THREE.Vector2(r, y)).reverse(),
    segments
  );
}

/** Rosca M6 (crestas cada 1 mm) de y = 0 a y = -len. */
function threadProfile(len: number): [number, number][] {
  const pts: [number, number][] = [
    [0, 0],
    [ROD_R - THREAD_DEPTH, 0],
  ];
  for (let s = 0; s < len; s += PITCH) {
    pts.push([ROD_R - THREAD_DEPTH, -s], [ROD_R, -(s + PITCH / 2)]);
  }
  pts.push([ROD_R - THREAD_DEPTH, -len], [0, -len]);
  return pts;
}

/* ------------------------------------------------------------------ */
/* Piezas (eje largo en -Y, la punta de trabajo en y = 0)              */
/* ------------------------------------------------------------------ */

/** Perfil del mango de madera torneado (s desde la boca, r), dibujado para 12 cm y escalado al largo real. */
const HANDLE_PROFILE: [number, number][] = [
  [0, 0.32], [0.02, 0.7], [0.08, 0.76], [1.1, 0.78], [1.15, 0.86], [1.35, 0.98], [1.7, 1.02], [2.2, 0.98],
  [3.6, 0.92], [5.2, 1.0], [7, 1.22], [8.6, 1.42], [9.3, 1.5], [9.35, 1.46], [9.45, 1.46], [9.5, 1.52],
  [10.3, 1.55], [10.35, 1.51], [10.45, 1.51], [10.5, 1.55], [11.2, 1.45], [11.65, 1.15], [11.9, 0.7], [12, 0],
];

/** Varilla roscada y mango de madera; arranca en la cara trasera del sello (`startY`). */
export function HandleAssembly({ startY }: { startY: number }) {
  const { rod, handle, wood } = useMemo(() => {
    const rodLen = ROD_INSIDE_STAMP + ROD_VISIBLE + ROD_INSIDE_HANDLE;
    const rodGeo = lathe(threadProfile(rodLen), 20);
    rodGeo.translate(0, ROD_INSIDE_STAMP, 0);
    const k = HANDLE_LENGTH / 12;
    const handleGeo = lathe(HANDLE_PROFILE.map(([s, r]) => [r, -s * k]), 64);
    handleGeo.translate(0, -ROD_VISIBLE, 0);
    return { rod: rodGeo, handle: handleGeo, wood: woodTexture() };
  }, []);
  return (
    <group position={[0, startY, 0]}>
      <mesh geometry={rod} castShadow>
        <meshStandardMaterial {...STEEL} roughness={0.32} />
      </mesh>
      <mesh geometry={handle} castShadow>
        <meshStandardMaterial color={wood ? '#ffffff' : '#8a5530'} map={wood} metalness={0} roughness={0.55} />
      </mesh>
    </group>
  );
}

/** Prisionero M6 negro (adaptación para remachadora), con la boca hexagonal arriba. */
export function SetScrew() {
  const geo = useMemo(() => lathe(threadProfile(SET_SCREW_LENGTH), 20), []);
  return (
    <group>
      <mesh geometry={geo} castShadow>
        <meshStandardMaterial color="#1c1c1f" metalness={0.7} roughness={0.42} />
      </mesh>
      <mesh position={[0, 0.002, 0]}>
        <cylinderGeometry args={[0.15, 0.15, 0.006, 6]} />
        <meshStandardMaterial color="#000000" roughness={1} />
      </mesh>
    </group>
  );
}

/** Mango metálico de golpe: rosca M6 en la punta, cuerpo moleteado y virolas lisas. */
export function StrikeHandle() {
  const { stud, body, knurl, tex } = useMemo(() => {
    const studGeo = lathe(threadProfile(1), 20);
    const bodyGeo = lathe(
      [
        [0, -1], [0.85, -1], [1.0, -1.12], [1.0, -1.6], [1.1, -1.7], [1.1, -10.2], [1.0, -10.3],
        [1.0, -10.85], [0.88, -STRIKE_LENGTH], [0, -STRIKE_LENGTH],
      ],
      64
    );
    const knurlGeo = new THREE.CylinderGeometry(1.13, 1.13, 8.3, 72, 1, true);
    knurlGeo.translate(0, -5.95, 0);
    const t = knurlTexture();
    if (t) t.repeat.set(22, 16);
    return { stud: studGeo, body: bodyGeo, knurl: knurlGeo, tex: t };
  }, []);
  return (
    <group>
      <mesh geometry={stud} castShadow>
        <meshStandardMaterial {...STEEL} />
      </mesh>
      <mesh geometry={body} castShadow>
        <meshStandardMaterial {...STEEL} roughness={0.22} />
      </mesh>
      <mesh geometry={knurl} castShadow>
        <meshStandardMaterial color="#a9adb3" metalness={1} roughness={0.5} roughnessMap={tex} bumpMap={tex} bumpScale={14} />
      </mesh>
    </group>
  );
}

/** Calentador eléctrico: tubo de acero, empuñadura de goma negra y el cable enrollado. */
export function Heater() {
  const { tube, grip, cable } = useMemo(() => {
    const t = HEATER_TUBE;
    const g = HEATER_GRIP;
    const tubeGeo = lathe(
      [
        [0, 0], [0.86, 0], [0.92, -0.06], [0.92, -6.8], [1.0, -7.6], [1.08, -8.3], [1.08, -t],
      ],
      48
    );
    const gripGeo = lathe(
      [
        [1.08, -t], [1.5, -t - 0.08], [1.58, -t - 0.35], [1.58, -t - 1.2], [1.4, -t - 1.6], [1.32, -t - 3],
        [1.36, -t - 7], [1.48, -t - 10], [1.45, -t - 12.2], [1.2, -t - 12.8], [0.5, -t - g], [0, -t - g - 0.02],
      ],
      48
    );
    const end = -t - g;
    const curve = new THREE.CatmullRomCurve3(
      [
        [0, end + 0.2, 0], [0, end - 1.2, 0], [0.8, end - 2.6, 0.3], [2.6, end - 3, 0.6], [3.6, end - 1, 0.5],
        [3.4, end + 4, 0.2], [3.9, end + 8, -0.2], [4.8, end + 5, -0.4], [5.2, end + 1, -0.1], [4.6, end - 2.4, 0.3],
        [6.4, end - 3.4, 0.4], [8.5, end - 3.6, 0.2],
      ].map(([x, y, z]) => new THREE.Vector3(x, y, z))
    );
    const cableGeo = new THREE.TubeGeometry(curve, 160, 0.22, 10, false);
    return { tube: tubeGeo, grip: gripGeo, cable: cableGeo };
  }, []);
  return (
    <group>
      <mesh geometry={tube} castShadow>
        <meshStandardMaterial {...STEEL} roughness={0.2} />
      </mesh>
      <mesh geometry={grip} castShadow>
        <meshStandardMaterial color="#1b1b1b" metalness={0} roughness={0.78} />
      </mesh>
      <mesh geometry={cable} castShadow>
        <meshStandardMaterial color="#141414" metalness={0} roughness={0.6} />
      </mesh>
    </group>
  );
}

/** Base de aluminio para remachadora, con el encastre de bronce arriba. Centrada. */
export function RivetBase() {
  return (
    <group>
      <RoundedBox args={[BASE_SIDE, BASE_THICKNESS, BASE_SIDE]} radius={0.12} smoothness={3} castShadow>
        <meshStandardMaterial color="#d3d6da" metalness={1} roughness={0.36} />
      </RoundedBox>
      <mesh position={[0, BASE_THICKNESS / 2 + 0.45, 0]} castShadow>
        <cylinderGeometry args={[0.55, 0.58, 0.9, 40]} />
        <meshStandardMaterial {...BRASS} />
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Escena: las piezas en fila (o en dos), a escala, entrando en cuadro */
/* ------------------------------------------------------------------ */

type Piece = {
  key: string;
  /** Ancho y alto aproximados en pantalla (cm), para acomodarlas. */
  w: number;
  h: number;
  node: ReactNode;
};

/** Pieza larga (eje en -Y desde `top` hasta `bottom`) inclinada en diagonal y centrada. */
function Long({ top, bottom, children }: { top: number; bottom: number; children: ReactNode }) {
  return (
    <group quaternion={QUAT}>
      <group position={[0, -(top + bottom) / 2, 0]}>{children}</group>
    </group>
  );
}

const longBox = (len: number, diam: number) => ({ w: Math.abs(DIR.x) * len + diam, h: Math.abs(DIR.y) * len + diam });

/** Se acomoda con suavidad cuando cambia la fila y entra creciendo (lo recién sumado aparece). */
function Slot({ x, y, delay, children }: { x: number; y: number; delay: number; children: ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  const born = useRef<number | null>(null);
  useFrame(({ clock }, dt) => {
    const g = ref.current;
    if (!g) return;
    if (born.current === null) {
      born.current = clock.elapsedTime;
      g.position.set(x, y, 0);
    }
    const k = Math.min(1, dt * 6);
    g.position.x += (x - g.position.x) * k;
    g.position.y += (y - g.position.y) * k;
    const target = clock.elapsedTime - born.current > delay ? 1 : 0.0001;
    const s = g.scale.x + (target - g.scale.x) * k;
    g.scale.setScalar(Math.max(0.0001, s));
  });
  return (
    <group ref={ref} scale={0.0001}>
      {children}
    </group>
  );
}

const GAP = 1.8;
/** Alto visible a la distancia del sello (cámara a 14,5 u, fov 28). */
const VIEW_H = 2 * 14.6 * Math.tan((14 * Math.PI) / 180);

export function KitScene({
  stamp,
  stampTop,
  stampBack,
  stampWidth,
  accessories,
}: {
  /** El sello (su diseño en bronce), o null en un pedido sin sello. */
  stamp: ReactNode | null;
  /** Cara del relieve y cara trasera del sello, en y. */
  stampTop: number;
  stampBack: number;
  stampWidth: number;
  accessories: KitAccessory[];
}) {
  const size = useThree((s) => s.size);
  const aspect = size.width / Math.max(1, size.height);

  const pieces: Piece[] = [];
  if (stamp) {
    const bottom = stampBack - ROD_VISIBLE - HANDLE_LENGTH;
    pieces.push({
      key: 'sello',
      ...longBox(stampTop - bottom, Math.max(3.1, stampWidth)),
      node: (
        <Long top={stampTop} bottom={bottom}>
          {stamp}
          <HandleAssembly startY={stampBack} />
          {/* el prisionero, suelto al lado del sello */}
          <group position={[Math.max(1.6, stampWidth / 2 + 1.2), -1.4, 0.6]}>
            <SetScrew />
          </group>
        </Long>
      ),
    });
  }
  for (const a of accessories) {
    if (a === 'MANGO_GOLPE') {
      pieces.push({
        key: a,
        ...longBox(STRIKE_LENGTH, 2.3),
        node: (
          <Long top={0} bottom={-STRIKE_LENGTH}>
            <StrikeHandle />
          </Long>
        ),
      });
    } else if (a === 'SOLDADOR') {
      const box = longBox(HEATER_TUBE + HEATER_GRIP, 3.2);
      pieces.push({
        key: a,
        w: box.w + 2,
        h: box.h,
        node: (
          <Long top={0} bottom={-(HEATER_TUBE + HEATER_GRIP)}>
            <Heater />
          </Long>
        ),
      });
    } else if (a === 'BASE_REMACHADORA') {
      pieces.push({
        key: a,
        w: BASE_SIDE * 1.25,
        h: BASE_SIDE * 0.75,
        node: (
          <group rotation={[0.95, -0.35, 0]}>
            <RivetBase />
          </group>
        ),
      });
    }
  }

  // Una fila o dos: la que deje las piezas más grandes.
  const availW = VIEW_H * aspect * 0.84;
  const availH = VIEW_H * 0.6;
  let best = { scale: 0, rows: [pieces] };
  for (const n of pieces.length > 2 ? [1, 2] : [1]) {
    const per = Math.ceil(pieces.length / n);
    const rows = Array.from({ length: n }, (_, i) => pieces.slice(i * per, (i + 1) * per)).filter((r) => r.length);
    const widths = rows.map((r) => r.reduce((s, p) => s + p.w, 0) + GAP * (r.length - 1));
    const heights = rows.map((r) => Math.max(...r.map((p) => p.h)));
    const totalH = heights.reduce((s, h) => s + h, 0) + GAP * (rows.length - 1);
    const scale = Math.min(availW / Math.max(...widths), availH / totalH, 0.42);
    if (scale > best.scale) best = { scale, rows };
  }

  const placed: { piece: Piece; x: number; y: number }[] = [];
  const rowHeights = best.rows.map((r) => Math.max(...r.map((p) => p.h)));
  const totalH = rowHeights.reduce((s, h) => s + h, 0) + GAP * (best.rows.length - 1);
  let yCursor = totalH / 2;
  best.rows.forEach((row, ri) => {
    const rowW = row.reduce((s, p) => s + p.w, 0) + GAP * (row.length - 1);
    let xCursor = -rowW / 2;
    const y = yCursor - rowHeights[ri] / 2;
    for (const p of row) {
      placed.push({ piece: p, x: xCursor + p.w / 2, y });
      xCursor += p.w + GAP;
    }
    yCursor -= rowHeights[ri] + GAP;
  });

  return (
    <KitScale scale={best.scale}>
      {placed.map(({ piece, x, y }, i) => (
        <Slot key={piece.key} x={x} y={y} delay={i * 0.12}>
          {piece.node}
        </Slot>
      ))}
    </KitScale>
  );
}

/** Escala de todo el conjunto, suavizada (al sumar algo, se achica sin saltos). */
function KitScale({ scale, children }: { scale: number; children: ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    const g = ref.current;
    if (!g) return;
    const s = g.scale.x + (scale - g.scale.x) * Math.min(1, dt * 5);
    g.scale.setScalar(s);
  });
  return (
    <group ref={ref} scale={scale} position={[0, 0.4, 0]}>
      {children}
    </group>
  );
}
