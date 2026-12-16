'use client';

import { Suspense, useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, Environment, Float, Lightformer } from '@react-three/drei';
import { Bloom, EffectComposer, N8AO, ToneMapping, Vignette } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import * as THREE from 'three';
import { createAlcohnLogoShapes, type LogoShapes } from './alcohnLogoShape';
import { insideWithClearance, LACRE_CHAMFER, outlineBounds, type StampForm } from './stampForms';
import { KitScene, type KitAccessory } from './KitPieces';

/*
 * Medidas en unidades de escena (1 u = 10 mm), tomadas de un sello real de 40 mm.
 */
export const BASE_WIDTH = 4; // lado largo del bloque
const MARGIN = BASE_WIDTH / 40; // 1 mm del diseño al borde
export const BLOCK_THICKNESS = 0.6; // bloque macizo debajo del fondo fresado
export const RELIEF = 0.3; // altura del relieve: 3 mm
const FLANK_DEG = 15; // fresa cónica: flanco a 15° de la vertical
const EDGE_CHAMFER = 0.012; // chaflán del bloque

/* Agujero roscado M6 de la cara trasera (donde va la varilla del mango). */
const M6 = {
  major: 0.3, // radio exterior de la rosca (Ø6 mm)
  minor: 0.246, // radio del agujero de la mecha (Ø4,9 mm)
  pitch: 0.1, // paso 1 mm
  depth: 0.36, // largo roscado
  tip: 0.148, // punta cónica de la mecha (118°)
  chamfer: 0.03, // bisel de la boca: 0,3 mm más allá del Ø exterior
};
/** El bisel es a 45° y baja desde el borde hasta el Ø del agujero: ahí empieza la rosca, sin escalón. */
const BEVEL_DEPTH = M6.major + M6.chamfer - M6.minor;

/* Escena: el sello flota sobre el piso, mirando a cámara. */
const FLOOR_Y = -2.75; // por debajo del radio de la pieza: aunque gire, no toca el piso
const TILT = 0.95; // inclinación hacia la cámara (rad)

/* ------------------------------------------------------------------ */
/* Texturas de mecanizado (canvas, sin descargas)                      */
/* ------------------------------------------------------------------ */

function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Escala de las texturas generadas (1 = tamaño completo). En celular se usa menos: Safari tiene un
 * tope de memoria para todos los lienzos de la página y, si se pasa, los demás (el mat, el fresado)
 * quedan en blanco. Se dibuja igual, con el lienzo más chico y la escala aplicada.
 */
let textureScale = 1;
export function setStampTextureScale(scale: number) {
  textureScale = scale;
}

function canvasTexture(w: number, h: number, draw: (ctx: CanvasRenderingContext2D, rand: () => number) => void, seed: number) {
  const s = textureScale;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w * s));
  canvas.height = Math.max(1, Math.round(h * s));
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
  draw(ctx, rng(seed));
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 16;
  tex.colorSpace = THREE.NoColorSpace;
  return tex;
}

/** Cara del relieve: planeada y pulida. Lijado fino en una dirección y algunos rayones. */
function faceTexture() {
  return canvasTexture(1024, 1024, (ctx, rand) => {
    ctx.fillStyle = 'rgb(120,120,120)';
    ctx.fillRect(0, 0, 1024, 1024);
    for (let i = 0; i < 2600; i++) {
      const y = rand() * 1024;
      const v = rand() > 0.5 ? 255 : 40;
      ctx.strokeStyle = `rgba(${v},${v},${v},${0.06 + rand() * 0.16})`;
      ctx.lineWidth = 0.4 + rand() * 0.6;
      const x = rand() * 1024;
      const len = 40 + rand() * 260;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + len, y + (rand() - 0.5) * 6);
      ctx.stroke();
    }
    for (let i = 0; i < 700; i++) {
      const x = rand() * 1024;
      const y = rand() * 1024;
      const a = rand() * Math.PI;
      const len = 10 + rand() * 90;
      ctx.strokeStyle = `rgba(255,255,255,${0.35 + rand() * 0.4})`;
      ctx.lineWidth = 0.6 + rand() * 0.8;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
      ctx.stroke();
    }
  }, 11);
}

/**
 * Planeado: arcos superpuestos en pasadas paralelas (las "medialunas" de las fotos).
 * Se usa en el fondo fresado y en la cara trasera.
 */
function facingTexture(aspect: number, seed: number, overlay?: (ctx: CanvasRenderingContext2D, W: number, H: number) => void) {
  const W = 2048;
  const H = Math.round(W / aspect);
  return canvasTexture(W, H, (ctx, rand) => {
    ctx.fillStyle = 'rgb(150,150,150)';
    ctx.fillRect(0, 0, W, H);
    const toolR = W * 0.09;
    const stepOver = toolR * 0.9;
    const feed = 5;
    for (let row = -1; row * stepOver < H + toolR; row++) {
      const cy = row * stepOver;
      const dir = row % 2 === 0 ? 1 : -1;
      for (let x = -toolR; x < W + toolR; x += feed) {
        const cx = dir > 0 ? x : W - x;
        const v = rand() > 0.5 ? 255 : 30;
        ctx.strokeStyle = `rgba(${v},${v},${v},${0.025 + rand() * 0.05})`;
        ctx.lineWidth = 0.8 + rand();
        ctx.beginPath();
        const start = dir > 0 ? -Math.PI / 2 : Math.PI / 2;
        ctx.arc(cx, cy, toolR, start, start + Math.PI);
        ctx.stroke();
      }
    }
    for (let i = 0; i < 900; i++) {
      const x = rand() * W;
      const y = rand() * H;
      const a = rand() * Math.PI;
      const len = 8 + rand() * 40;
      ctx.strokeStyle = `rgba(220,220,220,${0.1 + rand() * 0.2})`;
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
      ctx.stroke();
    }
    overlay?.(ctx, W, H);
  }, seed);
}

/* Texto grabado en la cara trasera, arriba y abajo del agujero roscado. */
const ENGRAVING = { top: 'Industria Argentina', bottom: 'ALC - 2026' };
/**
 * Orientación del grabado: girado 180° para que su "arriba" coincida con el del
 * logo (se lee derecho al dar vuelta el sello de costado, como una página).
 */
const ENGRAVING_ROTATE_180 = true;

/**
 * Dorso de una tira (sello largo y bajo): el grabado va a los costados del agujero, en dos
 * renglones por lado, en vez de arriba y abajo. `widthMm` es el ancho real del bloque.
 */
export type StripEngraving = { widthMm: number };

/** Escribe el texto del grabado (silueta llena) centrado en el canvas (W = 40 mm de ancho). */
function drawEngravingText(ctx: CanvasRenderingContext2D, W: number, H: number, strip?: StripEngraving) {
  const mm = strip ? W / strip.widthMm : W / 40;
  const holeR = (M6.major + M6.chamfer) * 10 * mm;
  const c = ctx as CanvasRenderingContext2D & { letterSpacing?: string };
  ctx.save();
  if (ENGRAVING_ROTATE_180) {
    ctx.translate(W, H);
    ctx.rotate(Math.PI);
  }
  ctx.fillStyle = '#000';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (strip) {
    drawStripEngraving(ctx, W, H, mm, holeR);
    ctx.restore();
    return;
  }
  ctx.font = `600 ${Math.round(2.3 * mm)}px "Helvetica Neue", Arial, sans-serif`;
  c.letterSpacing = `${Math.round(0.25 * mm)}px`;
  ctx.fillText(ENGRAVING.top.toUpperCase(), W / 2, H / 2 - holeR - 3.2 * mm);
  ctx.font = `700 ${Math.round(2.9 * mm)}px "Helvetica Neue", Arial, sans-serif`;
  c.letterSpacing = `${Math.round(0.45 * mm)}px`;
  ctx.fillText(ENGRAVING.bottom, W / 2, H / 2 + holeR + 3.6 * mm);
  ctx.restore();
}

/** Dos renglones a cada lado del agujero, achicados hasta que entren en el lugar libre. */
function drawStripEngraving(ctx: CanvasRenderingContext2D, W: number, H: number, mm: number, holeR: number) {
  const c = ctx as CanvasRenderingContext2D & { letterSpacing?: string };
  const [topA, topB] = ENGRAVING.top.toUpperCase().split(' ');
  const [botA, botB] = ENGRAVING.bottom.split(' - ');
  const sides = [
    { x: (W / 2 - holeR) / 2, lines: [topA, topB ?? ''] },
    { x: W - (W / 2 - holeR) / 2, lines: [botA, botB ?? ''] },
  ];
  const room = W / 2 - holeR - 2.4 * mm; // ancho libre de cada lado, con 1,2 mm de aire a cada lado
  const maxH = H / mm; // alto del bloque en mm
  for (const side of sides) {
    let size = Math.min(2.6, maxH * 0.2) * mm;
    for (let i = 0; i < 12; i++) {
      ctx.font = `600 ${Math.round(size)}px "Helvetica Neue", Arial, sans-serif`;
      c.letterSpacing = `${Math.round(size * 0.1)}px`;
      const wide = Math.max(...side.lines.map((l) => ctx.measureText(l).width));
      if (wide <= room) break;
      size *= 0.92;
    }
    const gap = size * 0.62;
    ctx.fillText(side.lines[0], side.x, H / 2 - gap);
    ctx.fillText(side.lines[1], side.x, H / 2 + gap);
  }
}

/**
 * Grabado en V (fresa de 0,2 mm a 30° por lado): la profundidad crece desde el
 * borde de cada trazo hacia el centro, así las paredes quedan inclinadas y
 * agarran la luz. Se aproxima con la silueta desenfocada y recortada al trazo.
 * Pinta `fill` con opacidad = profundidad.
 */
function drawEngraving(ctx: CanvasRenderingContext2D, W: number, H: number, fill: string, strip?: StripEngraving) {
  // Lienzos auxiliares al tamaño real de la textura (con su escala), y se liberan al terminar.
  const s = textureScale;
  const pw = Math.max(1, Math.round(W * s));
  const ph = Math.max(1, Math.round(H * s));
  const mm = pw / 40;
  const mask = document.createElement('canvas');
  mask.width = pw;
  mask.height = ph;
  const m = mask.getContext('2d')!;
  m.setTransform(pw / W, 0, 0, ph / H, 0, 0);
  drawEngravingText(m, W, H, strip);

  const depth = document.createElement('canvas');
  depth.width = pw;
  depth.height = ph;
  const d = depth.getContext('2d')!;
  // ancho de la pared inclinada ≈ 0,1 mm a cada lado del trazo
  d.filter = `blur(${Math.max(1, 0.09 * mm).toFixed(1)}px)`;
  d.drawImage(mask, 0, 0);
  d.filter = 'none';
  d.globalCompositeOperation = 'destination-in'; // solo dentro del trazo
  d.drawImage(mask, 0, 0);
  d.globalCompositeOperation = 'source-in'; // teñir con el valor pedido
  d.fillStyle = fill;
  d.fillRect(0, 0, pw, ph);

  ctx.drawImage(depth, 0, 0, W, H);
  mask.width = mask.height = 0;
  depth.width = depth.height = 0;
}

/** Mapas del dorso: el texto queda hundido en V, con el fondo del surco algo más mate y oscuro. */
function backTextures(aspect: number, strip?: StripEngraving) {
  const bump = facingTexture(aspect, 61, (ctx, W, H) => drawEngraving(ctx, W, H, 'rgb(25,25,25)', strip));
  const rough = facingTexture(aspect, 61, (ctx, W, H) => drawEngraving(ctx, W, H, 'rgb(200,200,200)', strip));
  const cw = 2048;
  const ch = Math.round(2048 / aspect);
  const color = canvasTexture(
    cw,
    ch,
    (ctx) => {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, cw, ch);
      drawEngraving(ctx, cw, ch, 'rgb(150,132,104)', strip);
    },
    1,
  );
  color.colorSpace = THREE.SRGBColorSpace;
  return { bump, rough, color };
}

/**
 * Laterales lijados: rayas horizontales que recorren todo el ancho (sin cortes)
 * y cuya intensidad ondula suave a lo largo, como el lijado a mano. Es continua
 * en los bordes, así no se nota la unión ni en las esquinas del bloque.
 */
function sandedTexture(seed: number) {
  const W = 2048;
  const H = 1024;
  return canvasTexture(W, H, (ctx, rand) => {
    ctx.fillStyle = 'rgb(150,150,150)';
    ctx.fillRect(0, 0, W, H);
    const seg = 16;
    for (let i = 0; i < 1500; i++) {
      const y = rand() * H;
      const light = rand() > 0.5;
      const base = 0.04 + rand() * 0.12;
      const width = 0.5 + rand() * 1.4;
      const k = 1 + Math.floor(rand() * 3); // ondas enteras: empalma en los bordes
      const ph = rand() * Math.PI * 2;
      const drift = (rand() - 0.5) * 2; // leve ondulación vertical
      for (let x = 0; x < W; x += seg) {
        const t0 = x / W;
        const t1 = (x + seg) / W;
        const a = base * (0.55 + 0.45 * Math.sin(2 * Math.PI * k * t0 + ph));
        const v = light ? 245 : 35;
        ctx.strokeStyle = `rgba(${v},${v},${v},${a})`;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(x, y + drift * Math.sin(2 * Math.PI * t0));
        ctx.lineTo(x + seg, y + drift * Math.sin(2 * Math.PI * t1));
        ctx.stroke();
      }
    }
  }, seed);
}

/**
 * Flancos del relieve (fresa cónica). Una imagen cubre exactamente el alto del
 * flanco: arriba (y = 0 del canvas) el filo con la cara, abajo el pie.
 * - Pasadas de profundidad: escalones horizontales finos que agarran la luz.
 * - Filo superior más brillante y liso (el corte final de la cara).
 * - Pie más oscuro y rugoso: ahí se junta suciedad y algo de óxido.
 */
function flankTextures() {
  const W = 1024;
  const H = 512;
  const steps = 14; // ~0,2 mm por pasada en 3 mm de relieve
  const EDGE = 0.06; // fracción del alto con el filo brillante
  const FOOT = 0.22; // fracción del alto con el pie oscurecido

  // Rugosidad y relieve (gris: claro = más rugoso / más alto).
  const rough = canvasTexture(
    W,
    H,
    (ctx, rand) => {
      ctx.fillStyle = 'rgb(150,150,150)';
      ctx.fillRect(0, 0, W, H);
      for (let k = 0; k < steps; k++) {
        const y0 = (k / steps) * H;
        const h = H / steps;
        const g = ctx.createLinearGradient(0, y0, 0, y0 + h);
        const j = (rand() - 0.5) * 30;
        g.addColorStop(0, `rgb(${120 + j},${120 + j},${120 + j})`);
        g.addColorStop(0.8, `rgb(${185 + j},${185 + j},${185 + j})`);
        g.addColorStop(1, `rgb(${95 + j},${95 + j},${95 + j})`);
        ctx.fillStyle = g;
        ctx.fillRect(0, y0, W, h);
      }
      // rayado fino a lo largo del flanco (vibración de la herramienta)
      for (let i = 0; i < 900; i++) {
        const y = rand() * H;
        const v = rand() > 0.5 ? 235 : 40;
        ctx.strokeStyle = `rgba(${v},${v},${v},${0.05 + rand() * 0.12})`;
        ctx.lineWidth = 0.5 + rand();
        const x = rand() * W;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + 60 + rand() * 400, y + (rand() - 0.5) * 2);
        ctx.stroke();
      }
      // filo superior: liso
      const e = ctx.createLinearGradient(0, 0, 0, EDGE * H);
      e.addColorStop(0, 'rgba(40,40,40,0.9)');
      e.addColorStop(1, 'rgba(40,40,40,0)');
      ctx.fillStyle = e;
      ctx.fillRect(0, 0, W, EDGE * H);
      // pie: más rugoso, con manchas
      const f = ctx.createLinearGradient(0, H * (1 - FOOT), 0, H);
      f.addColorStop(0, 'rgba(230,230,230,0)');
      f.addColorStop(1, 'rgba(230,230,230,0.7)');
      ctx.fillStyle = f;
      ctx.fillRect(0, H * (1 - FOOT), W, FOOT * H);
    },
    83,
  );

  // Color (multiplica al latón): filo claro, cuerpo algo más cálido, pie oscurecido.
  const color = canvasTexture(
    W,
    H,
    (ctx, rand) => {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(EDGE, '#f2ece2');
      g.addColorStop(0.45, '#e6dccb');
      g.addColorStop(1 - FOOT, '#d6c7ad');
      g.addColorStop(1, '#8c7550');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      // manchas suaves de oxidación cerca del pie
      for (let i = 0; i < 70; i++) {
        const x = rand() * W;
        const y = H * (1 - FOOT * rand() * 1.2);
        const r = 10 + rand() * 50;
        const s = ctx.createRadialGradient(x, y, 0, x, y, r);
        s.addColorStop(0, `rgba(110,82,40,${0.12 + rand() * 0.2})`);
        s.addColorStop(1, 'rgba(110,82,40,0)');
        ctx.fillStyle = s;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
      }
    },
    97,
  );
  color.colorSpace = THREE.SRGBColorSpace;
  return { rough, color };
}

type BrassOpts = {
  color: string;
  roughness: number;
  map: THREE.Texture;
  bump?: number;
  brushed?: number;
  side?: THREE.Side;
};

/**
 * Latón mecanizado. `brushed` activa el brillo anisotrópico del lijado
 * (el reflejo se estira a lo largo de las líneas, como en el metal real).
 */
function brass({ color, roughness, map, bump = 0.15, brushed = 0, side = THREE.FrontSide }: BrassOpts) {
  return new THREE.MeshPhysicalMaterial({
    color,
    metalness: 1,
    roughness,
    roughnessMap: map,
    bumpMap: map,
    bumpScale: bump,
    anisotropy: brushed,
    envMapIntensity: 1,
    side,
  });
}

/* ------------------------------------------------------------------ */
/* Geometría                                                           */
/* ------------------------------------------------------------------ */

/**
 * Extrusión "hacia arriba" (+Y) con flanco cónico: la cara superior es el
 * contorno exacto y se ensancha hacia abajo `height * tan(ángulo)`.
 * Usa el bisel de ExtrudeGeometry con un solo segmento, que es lineal.
 */
function taperedExtrude(shapes: THREE.Shape[] | THREE.Shape, height: number, flankDeg: number, below = 0.05) {
  const geo = new THREE.ExtrudeGeometry(shapes, {
    depth: below,
    bevelEnabled: true,
    bevelThickness: height,
    bevelSize: height * Math.tan((flankDeg * Math.PI) / 180),
    bevelOffset: 0,
    bevelSegments: 1,
    curveSegments: 6,
  });
  // z = -height (cara superior) → y = +height ; z = 0 (pie del flanco) → y = 0
  geo.rotateX(Math.PI / 2);
  return geo;
}

/**
 * Rosca M6 interior: perfil de 60° girado y estirado en hélice (sube un paso
 * por vuelta). El eje es +Y, con y = 0 en la boca del agujero.
 */
function threadGeometry() {
  const { major, minor, pitch, depth } = M6;
  const pts: THREE.Vector2[] = [];
  for (let y = -pitch; y <= depth + pitch; y += pitch) {
    pts.push(new THREE.Vector2(minor, y));
    pts.push(new THREE.Vector2(major, y + pitch * 0.38));
    pts.push(new THREE.Vector2(major, y + pitch * 0.5));
    pts.push(new THREE.Vector2(minor, y + pitch * 0.88));
  }
  const geo = new THREE.LatheGeometry(pts, 72);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) + uv.getX(i) * pitch; // hélice
    // arranca donde termina el bisel (lo que queda por encima lo tapa el cono del bisel)
    pos.setY(i, THREE.MathUtils.clamp(y, BEVEL_DEPTH, depth));
  }
  geo.computeVertexNormals();
  return geo;
}

/** Bisel de la boca (45°, directo hasta el Ø del agujero) y punta cónica de la mecha. */
function holeEndsGeometry() {
  const { major, minor, depth, tip, chamfer } = M6;
  const mouth = new THREE.LatheGeometry(
    [new THREE.Vector2(major + chamfer, 0), new THREE.Vector2(minor, BEVEL_DEPTH)],
    72,
  );
  const bottom = new THREE.LatheGeometry([new THREE.Vector2(minor, depth), new THREE.Vector2(0.001, depth + tip)], 72);
  return { mouth, bottom };
}

/**
 * Diseño propio (p. ej. el vector del cliente) ya convertido en formas, con el margen del bloque.
 * `form`: placa rectangular (por defecto), `contorno` (alimentos: el bloque sigue `outline`)
 * o `lacre` (cabezal redondo de `diameter`, diseño en bajorrelieve).
 */
export type StampDesign = {
  logo: LogoShapes;
  margin: number;
  form?: StampForm;
  outline?: THREE.Vector2[] | null;
  diameter?: number;
  /**
   * Tira (sello largo y bajo): agujero M6 aunque el lado corto no llegue a 12 mm (alcanza con
   * que entre con aire) y grabado a los costados del agujero. Apagado, como hasta ahora.
   */
  stripBack?: boolean;
};

/** Medidas del bloque (ancho × profundidad) para un diseño, o las del sello de Alcohn. */
export function stampBlockSize(design?: StampDesign | null) {
  if (!design) return null;
  if (design.form === 'lacre' && design.diameter) return { width: design.diameter, depth: design.diameter };
  if (design.form === 'contorno' && design.outline) return outlineBounds(design.outline);
  return { width: design.logo.width + 2 * design.margin, depth: design.logo.height + 2 * design.margin };
}

/** El agujero M6 necesita lugar: en sellos muy finos (tiras de texto) no se dibuja. */
const MIN_SIDE_FOR_HOLE = 1.2;
/** Con `stripBack`: el agujero (Ø6,6 mm con el bisel) más 1,5 mm de bronce a cada lado. */
const MIN_STRIP_SIDE_FOR_HOLE = (M6.major + M6.chamfer) * 2 + 0.3;

export function Stamp({ design }: { design?: StampDesign | null } = {}) {
  if (design?.form === 'lacre') return <LacreHead design={design} />;
  return <PlateStamp design={design} />;
}

function PlateStamp({ design }: { design?: StampDesign | null }) {
  const parts = useMemo(() => {
    // Y del SVG hacia abajo: al girar la extrusión queda bien orientado visto desde arriba.
    const logo = design ? design.logo : createAlcohnLogoShapes(BASE_WIDTH - 2 * MARGIN, false);
    const margin = design ? design.margin : MARGIN;
    // Alimentos: el bloque sigue el contorno del diseño (corte con fresa recta).
    const outline = design?.form === 'contorno' && design.outline && design.outline.length >= 3 ? design.outline : null;
    const bounds = outline ? outlineBounds(outline) : null;
    const blockWidth = bounds ? bounds.width : logo.width + 2 * margin;
    const baseDepth = bounds ? bounds.depth : logo.height + 2 * margin;
    const withHole = outline
      ? insideWithClearance(outline, new THREE.Vector2(0, 0), M6.major + M6.chamfer + 0.08)
      : Math.min(blockWidth, baseDepth) >= (design?.stripBack ? MIN_STRIP_SIDE_FOR_HOLE : MIN_SIDE_FOR_HOLE);
    const strip = !outline && design?.stripBack && blockWidth / baseDepth > 1.6 ? { widthMm: blockWidth * 10 } : undefined;

    const relief = taperedExtrude(logo.shapes, RELIEF, FLANK_DEG, 0.05);

    // Bloque: solo los laterales con el chaflán (las tapas van aparte para poder agujerear la trasera).
    const hw = blockWidth / 2 - EDGE_CHAMFER;
    const hd = baseDepth / 2 - EDGE_CHAMFER;
    const rectPts = outline ?? [
      new THREE.Vector2(-hw, -hd),
      new THREE.Vector2(hw, -hd),
      new THREE.Vector2(hw, hd),
      new THREE.Vector2(-hw, hd),
    ];
    const block = new THREE.ExtrudeGeometry(new THREE.Shape(rectPts), {
      depth: BLOCK_THICKNESS - 2 * EDGE_CHAMFER,
      bevelEnabled: true,
      bevelThickness: EDGE_CHAMFER,
      bevelSize: EDGE_CHAMFER,
      bevelSegments: 1,
    });
    block.rotateX(Math.PI / 2);
    block.translate(0, -EDGE_CHAMFER, 0); // de y = 0 (fondo fresado) a y = -BLOCK_THICKNESS

    // Tapa superior (fondo fresado alrededor del relieve).
    // Gira al revés que el bloque: se espeja en Y para que un contorno quede en su lugar.
    const top = new THREE.ShapeGeometry(new THREE.Shape(rectPts.map((p) => new THREE.Vector2(p.x, -p.y))));
    top.rotateX(-Math.PI / 2);

    // Cara trasera con el agujero M6 en el centro.
    const backShape = new THREE.Shape(rectPts);
    if (withHole) backShape.holes.push(new THREE.Path().absarc(0, 0, M6.major + M6.chamfer, 0, Math.PI * 2, true));
    const back = new THREE.ShapeGeometry(backShape, 48);
    back.rotateX(Math.PI / 2);
    back.translate(0, -BLOCK_THICKNESS, 0);

    const thread = threadGeometry();
    const ends = holeEndsGeometry();

    // Texturas. Las UV de tapas y laterales están en unidades de escena:
    // se escalan para que una sola imagen cubra cada cara, sin mosaico.
    const face = faceTexture();
    face.repeat.set(1.1, 1.1);
    const floor = facingTexture(blockWidth / baseDepth, 23);
    floor.repeat.set(1 / blockWidth, 1 / baseDepth);
    floor.offset.set(0.5, 0.5);
    const backTex = backTextures(blockWidth / baseDepth, strip);
    for (const t of [backTex.bump, backTex.rough, backTex.color]) {
      t.repeat.set(1 / blockWidth, 1 / baseDepth);
      t.offset.set(0.5, 0.5);
    }
    const side = sandedTexture(37);
    side.repeat.set(1 / blockWidth, 1 / BLOCK_THICKNESS);
    // Flancos: en las UV laterales v = 1 − z, con z de −RELIEF (filo) a 0 (pie).
    // Se escala para que una imagen cubra justo ese alto (con un margen mínimo
    // para que el filtrado no mezcle el filo con el pie en el borde).
    const flank = flankTextures();
    const fr = 0.99 / RELIEF;
    for (const t of [flank.rough, flank.color]) {
      t.repeat.set(1 / blockWidth, fr);
      t.offset.set(0, 0.005 - ((fr * 1) % 1));
    }
    const threadTex = sandedTexture(5);

    const hidden = new THREE.MeshBasicMaterial({ visible: false });

    return {
      withHole,
      relief,
      block,
      top,
      back,
      thread,
      ends,
      mats: {
        hidden,
        face: brass({ color: '#e7c983', roughness: 0.42, map: face, bump: 0.1, brushed: 0.65 }),
        flank: new THREE.MeshPhysicalMaterial({
          color: '#e6c47c',
          map: flank.color,
          metalness: 1,
          roughness: 0.5,
          roughnessMap: flank.rough,
          bumpMap: flank.rough,
          bumpScale: 0.35,
          anisotropy: 0.5,
        }),
        floor: brass({ color: '#b8964f', roughness: 0.75, map: floor, bump: 0.3 }),
        side: brass({ color: '#d2b06a', roughness: 0.5, map: side, bump: 0.05, brushed: 0.75 }),
        back: new THREE.MeshPhysicalMaterial({
          color: '#c4a35e',
          map: backTex.color,
          metalness: 1,
          roughness: 0.62,
          roughnessMap: backTex.rough,
          bumpMap: backTex.bump,
          bumpScale: 0.9,
        }),
        // Dentro del agujero casi no entra luz: el reflejo del entorno no lo sabe, así que se apaga a mano.
        thread: Object.assign(brass({ color: '#9c7d42', roughness: 0.4, map: threadTex, bump: 0.02, side: THREE.DoubleSide }), {
          envMapIntensity: 0.35,
        }),
        holeBottom: new THREE.MeshPhysicalMaterial({
          color: '#4a3a1e',
          metalness: 1,
          roughness: 0.55,
          envMapIntensity: 0.08,
          side: THREE.DoubleSide,
        }),
      },
    };
  }, [design]);

  const { mats } = parts;
  return (
    <group>
      {/* ExtrudeGeometry: grupo 0 = tapas (ocultas, van aparte), grupo 1 = laterales */}
      <mesh geometry={parts.block} material={[mats.hidden, mats.side]} castShadow receiveShadow />
      <mesh geometry={parts.top} material={mats.floor} receiveShadow />
      <mesh geometry={parts.back} material={mats.back} castShadow receiveShadow />
      {parts.withHole && (
        <group position={[0, -BLOCK_THICKNESS, 0]}>
          <mesh geometry={parts.thread} material={mats.thread} />
          <mesh geometry={parts.ends.mouth} material={mats.thread} />
          <mesh geometry={parts.ends.bottom} material={mats.holeBottom} />
        </group>
      )}
      <mesh geometry={parts.relief} material={[mats.face, mats.flank]} castShadow receiveShadow />
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Cabezal de lacre                                                    */
/* ------------------------------------------------------------------ */

const LACRE = {
  engrave: 0.06, // bajorrelieve de 0,6 mm
  flankDeg: 15, // fresa cónica
  height: 1.57, // cabezal + cuello
};

/**
 * El hueco del bajorrelieve: fondo (el contorno, achicado por el flanco cónico) y flancos
 * hasta la cara. Sale de una extrusión con bisel de la que solo se conserva la parte de abajo;
 * se ve desde adentro, por eso el material va con `BackSide`.
 */
function engraveGeometry(shapes: THREE.Shape[], depth: number, flankDeg: number) {
  const s = depth * Math.tan((flankDeg * Math.PI) / 180);
  const full = new THREE.ExtrudeGeometry(shapes, {
    depth: 0.01,
    bevelEnabled: true,
    bevelThickness: depth,
    bevelSize: s,
    bevelOffset: -s,
    bevelSegments: 1,
    curveSegments: 6,
  });
  const src = full.index ? full.toNonIndexed() : full;
  const pos = src.attributes.position;
  const uv = src.attributes.uv;
  const keepPos: number[] = [];
  const keepUv: number[] = [];
  for (let i = 0; i < pos.count; i += 3) {
    // z < 0: tapa delantera (fondo) y bisel delantero (flanco); lo demás quedaría sobre la cara.
    if (Math.min(pos.getZ(i), pos.getZ(i + 1), pos.getZ(i + 2)) >= -1e-6) continue;
    for (let k = i; k < i + 3; k++) {
      keepPos.push(pos.getX(k), pos.getY(k), pos.getZ(k));
      keepUv.push(uv.getX(k), uv.getY(k));
    }
  }
  full.dispose();
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(keepPos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(keepUv, 2));
  geo.computeVertexNormals();
  geo.rotateX(-Math.PI / 2); // z → y: fondo en y = −depth, boca en y = 0
  return geo;
}

/**
 * Cabezal redondo de bronce para lacre (Ø 25 o 35 mm): cara plana con el diseño
 * en bajorrelieve cónico de 0,6 mm, canaleta en el costado y cuello para el mango.
 * Las formas del diseño vienen con Y hacia arriba (la cara gira con −90°).
 */
function LacreHead({ design }: { design: StampDesign }) {
  const parts = useMemo(() => {
    const R = (design.diameter ?? 2.5) / 2;
    const c = LACRE_CHAMFER;
    const rn = R * 0.55;
    const H = LACRE.height;
    const profile = [
      [0.001, -H],
      [rn - 0.05, -H],
      [rn, -H + 0.05],
      [rn, -0.92],
      [R - c, -0.92],
      [R, -0.88],
      [R, -0.65],
      [R - 0.06, -0.62],
      [R - 0.06, -0.53],
      [R, -0.5],
      [R, -c],
      [R - c, 0],
    ].map(([x, y]) => new THREE.Vector2(x, y));
    const body = new THREE.LatheGeometry(profile, 160);

    const shapes = design.logo.shapes;
    const faceShape = new THREE.Shape().absarc(0, 0, R - c, 0, Math.PI * 2, false);
    faceShape.holes = shapes.map((s) => new THREE.Path(s.getPoints()));
    const islands = shapes.flatMap((s) => s.holes.map((h) => new THREE.Shape(h.getPoints())));
    const face = new THREE.ShapeGeometry([faceShape, ...islands], 96);
    face.rotateX(-Math.PI / 2);

    const pocket = engraveGeometry(shapes, LACRE.engrave, LACRE.flankDeg);

    const faceTex = faceTexture();
    faceTex.repeat.set(1 / (2 * R), 1 / (2 * R));
    faceTex.offset.set(0.5, 0.5);
    const floorTex = facingTexture(1, 29);
    floorTex.repeat.set(1 / (2 * R), 1 / (2 * R));
    floorTex.offset.set(0.5, 0.5);
    const sideTex = sandedTexture(41);
    sideTex.repeat.set(3, 1);

    return {
      body,
      face,
      pocket,
      // Centro del cabezal en el origen de la escena (como el bloque del sello de Alcohn).
      offsetY: H / 2 + (RELIEF - BLOCK_THICKNESS) / 2,
      mats: {
        face: brass({ color: '#e7c983', roughness: 0.38, map: faceTex, bump: 0.1, brushed: 0.6 }),
        pocket: brass({ color: '#9c7b3c', roughness: 0.72, map: floorTex, bump: 0.3, side: THREE.BackSide }),
        body: brass({ color: '#d2b06a', roughness: 0.45, map: sideTex, bump: 0.05, brushed: 0.75, side: THREE.DoubleSide }),
      },
    };
  }, [design]);

  return (
    <group position={[0, parts.offsetY, 0]}>
      <mesh geometry={parts.body} material={parts.mats.body} castShadow receiveShadow />
      <mesh geometry={parts.face} material={parts.mats.face} receiveShadow />
      <mesh geometry={parts.pocket} material={parts.mats.pocket} receiveShadow />
    </group>
  );
}

/** Estado del puntero compartido con la escena (fuera de React para no re-renderizar). */
type PointerState = { x: number; y: number; dragging: boolean; lastMove: number };

/**
 * Inclina la pieza para que el frente (el logo) mire hacia el cursor, en toda
 * la página. Trabaja en ejes de cámara, así responde igual aunque la pieza se
 * haya dado vuelta. Mientras se arrastra queda quieta y el giro manual manda.
 * Con el cursor quieto un rato y `idle` activo, hace un vaivén suave.
 */
function PointerTilt({
  pointer,
  idle,
  children,
}: {
  pointer: React.MutableRefObject<PointerState>;
  idle: boolean;
  children: React.ReactNode;
}) {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }, dt) => {
    const g = ref.current;
    if (!g) return;
    const p = pointer.current;
    if (p.dragging) return;
    const quiet = performance.now() - p.lastMove > 2500;
    const sway = idle && quiet ? Math.sin(clock.elapsedTime * 0.45) * 0.3 : 0;
    const ty = p.x * 0.42 + sway; // cursor a la derecha: el frente gira a la derecha
    const tx = p.y * 0.22; // cursor abajo: el frente baja
    const k = 1 - Math.exp(-dt * 4); // suavizado independiente de los fps
    g.rotation.y += (ty - g.rotation.y) * k;
    g.rotation.x += (tx - g.rotation.x) * k;
  });
  return <group ref={ref}>{children}</group>;
}

const AXIS_X = new THREE.Vector3(1, 0, 0);
const AXIS_Y = new THREE.Vector3(0, 1, 0);

/**
 * Giro libre al arrastrar (tipo trackball): cada movimiento rota la pieza sobre
 * los ejes de la pantalla, así se puede dar vuelta en cualquier dirección sin
 * que los ejes se inviertan. Al soltar sigue un poco por inercia.
 */
function DragRotate({
  pointer,
  enabled,
  children,
}: {
  pointer: React.MutableRefObject<PointerState>;
  enabled: boolean;
  children: React.ReactNode;
}) {
  const ref = useRef<THREE.Group>(null);
  const gl = useThree((st) => st.gl);
  const vel = useRef({ x: 0, y: 0 });
  const releasedAt = useRef(0);
  const tmp = useMemo(() => ({ qx: new THREE.Quaternion(), qy: new THREE.Quaternion(), home: new THREE.Quaternion() }), []);

  useEffect(() => {
    if (!enabled) return;
    const el = gl.domElement;
    let last: { x: number; y: number; t: number } | null = null;

    const down = (e: PointerEvent) => {
      el.setPointerCapture(e.pointerId);
      pointer.current.dragging = true;
      last = { x: e.clientX, y: e.clientY, t: performance.now() };
      vel.current = { x: 0, y: 0 };
      el.style.cursor = 'grabbing';
    };
    const move = (e: PointerEvent) => {
      if (!last || !ref.current) return;
      const now = performance.now();
      const rad = (Math.PI * 1.4) / Math.max(320, el.clientWidth);
      const ay = (e.clientX - last.x) * rad;
      const ax = (e.clientY - last.y) * rad;
      tmp.qy.setFromAxisAngle(AXIS_Y, ay);
      tmp.qx.setFromAxisAngle(AXIS_X, ax);
      ref.current.quaternion.premultiply(tmp.qy).premultiply(tmp.qx);
      const dt = Math.max(1, now - last.t) / 1000;
      vel.current = { x: ax / dt, y: ay / dt };
      last = { x: e.clientX, y: e.clientY, t: now };
    };
    const up = (e: PointerEvent) => {
      if (!last) return;
      if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
      // si se quedó quieto antes de soltar, sin inercia
      if (performance.now() - last.t > 80) vel.current = { x: 0, y: 0 };
      last = null;
      releasedAt.current = performance.now();
      pointer.current.dragging = false;
      el.style.cursor = 'grab';
    };
    el.style.cursor = 'grab';
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    return () => {
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      el.style.cursor = '';
    };
  }, [enabled, gl, pointer, tmp]);

  // Al soltar: un poco de inercia y, tras una pausa para mirarlo, vuelve despacio
  // a quedar de frente (y desde ahí el frente sigue al cursor).
  useFrame((_, dt) => {
    const g = ref.current;
    if (!g || pointer.current.dragging) return;
    const v = vel.current;
    if (Math.abs(v.x) + Math.abs(v.y) > 0.01) {
      tmp.qy.setFromAxisAngle(AXIS_Y, v.y * dt);
      tmp.qx.setFromAxisAngle(AXIS_X, v.x * dt);
      g.quaternion.premultiply(tmp.qy).premultiply(tmp.qx);
      const decay = Math.exp(-dt * 4);
      v.x *= decay;
      v.y *= decay;
    }
    if (performance.now() - releasedAt.current > 1500) {
      g.quaternion.slerp(tmp.home, 1 - Math.exp(-dt * 1.1));
    }
  });

  return <group ref={ref}>{children}</group>;
}

/* ------------------------------------------------------------------ */
/* Estudio                                                             */
/* ------------------------------------------------------------------ */

export type StampBackground = 'dark' | 'light';
export type StampLighting = 'hdri-09' | 'hdri-08' | 'paneles';

/**
 * Fondo del escenario. `scene` va por encima de 1 en el claro porque el tono
 * de cine (ACES) oscurece los blancos: así el fondo 3D empata con el CSS.
 */
const THEMES = {
  dark: { css: '#0e0c0a', scene: new THREE.Color('#0e0c0a'), floor: '#1a1714', shadow: 0.85, vignette: 0.6, bloom: 0.35 },
  light: { css: '#ffffff', scene: new THREE.Color('#ffffff').multiplyScalar(3), floor: '', shadow: 0.42, vignette: 0, bloom: 0 },
} as const;

/** Poly Haven, CC0: "Studio Small 09" y "Studio Small 08" (1k), con la intensidad que mejor les queda. */
const HDRI: Record<Exclude<StampLighting, 'paneles'>, { file: string; intensity: number }> = {
  'hdri-09': { file: '/hdri/studio_small_09_1k.hdr', intensity: 1.3 },
  'hdri-08': { file: '/hdri/studio_small_08_1k.hdr', intensity: 0.65 },
};

/**
 * Iluminación: HDRI de estudio real (o paneles armados a mano) más luces
 * cercanas que recorren las caras y sacan el rayado y el fresado.
 */
export function Studio({
  lighting,
  background,
  fog = true,
  transparent = false,
  shadowMapSize = 2048,
  envResolution = 512,
}: {
  lighting: StampLighting;
  background: StampBackground;
  /** Niebla de fondo (apagarla cuando la cámara está lejos, p. ej. mirando desde arriba). */
  fog?: boolean;
  /** Sin color de fondo (para superponer el 3D sobre otra capa). */
  transparent?: boolean;
  /** Resolución del mapa de sombra de la luz principal (más chica en celular). */
  shadowMapSize?: number;
  /** Resolución del entorno (reflejos). Más chica en celular: se nota poco en un sello mate. */
  envResolution?: number;
}) {
  const theme = THEMES[background];
  const hdri = lighting === 'paneles' ? null : HDRI[lighting];
  return (
    <>
      {!transparent && <color attach="background" args={[theme.scene]} />}
      {fog && <fog attach="fog" args={[theme.scene, 16, 30]} />}

      {hdri ? (
        // Estudio fotográfico real (HDRI) + dos tiras finas que marcan los filos.
        <Environment files={hdri.file} resolution={envResolution} frames={1} environmentIntensity={hdri.intensity}>
          <Lightformer form="rect" intensity={6} color="#f4f1ff" position={[5, 1.4, -6]} rotation-y={-Math.PI / 4} scale={[10, 0.2, 1]} />
          <Lightformer form="rect" intensity={3} color="#ffcf8f" position={[-7, 1, 1.5]} rotation-y={Math.PI / 2} scale={[12, 0.15, 1]} />
          {/* softbox cenital: la cara del relieve, inclinada hacia cámara, lo refleja */}
          <Lightformer form="rect" intensity={1.4} color="#fff1dc" position={[-1.6, 8, 3]} rotation-x={Math.PI / 2} scale={[2.2, 5, 1]} />
          <Lightformer form="rect" intensity={0.8} color="#fff1dc" position={[2.2, 8, 2]} rotation-x={Math.PI / 2} scale={[1.2, 5, 1]} />
        </Environment>
      ) : (
        <Environment resolution={envResolution} frames={1} environmentIntensity={0.9}>
          <color attach="background" args={['#0a0807']} />
          {[-8, -4.5, -1, 2.5, 6].map((z, i) => (
            <Lightformer
              key={z}
              form="rect"
              intensity={i % 2 ? 1.6 : 3}
              color="#ffeccc"
              position={[0, 4.5, z]}
              rotation-x={Math.PI / 2}
              scale={[22, 1.6, 1]}
            />
          ))}
          <Lightformer form="rect" intensity={7} color="#ffcf8f" position={[-7, 2, 1.5]} rotation-y={Math.PI / 2} scale={[6, 2.6, 1]} />
          <Lightformer form="rect" intensity={10} color="#f4f1ff" position={[5, 1.4, -6]} rotation-y={-Math.PI / 4} scale={[10, 0.22, 1]} />
          <Lightformer form="rect" intensity={6} position={[7, 0.7, 2]} rotation-y={-Math.PI / 2} scale={[12, 0.15, 1]} />
          {[0, 1, 2, 3].map((k) => {
            const a = (k * Math.PI) / 2 + Math.PI / 4;
            return (
              <Lightformer
                key={k}
                form="rect"
                intensity={k % 2 ? 0.9 : 1.6}
                color="#ffd9a6"
                position={[Math.sin(a) * 9, 0.6, Math.cos(a) * 9]}
                rotation-y={a + Math.PI}
                scale={[6, 1.8, 1]}
              />
            );
          })}
        </Environment>
      )}

      {/* luz principal: recorre las caras y saca rayado y fresado */}
      <spotLight
        position={[-3.4, 4.2, 4]}
        angle={0.6}
        penumbra={0.9}
        intensity={55}
        decay={2}
        color="#ffd29a"
        castShadow
        shadow-mapSize={[shadowMapSize, shadowMapSize]}
        shadow-bias={-0.0002}
        shadow-normalBias={0.01}
      />
      {/* contraluz */}
      <spotLight position={[3.6, 2.8, -3.4]} angle={0.7} penumbra={1} intensity={50} decay={2} color="#fff4e6" />
      {/* relleno muy suave del frente */}
      <pointLight position={[2.5, 0.5, 5]} intensity={4} decay={2} color="#ffe3bd" />
    </>
  );
}

/**
 * Piso liso y mate (solo en el fondo oscuro). No recibe la sombra de la luz
 * principal, que caería corrida: la sombra es la de contacto, justo debajo.
 */
function Floor({ background }: { background: StampBackground }) {
  if (background === 'light') return null;
  return (
    <mesh rotation-x={-Math.PI / 2} position={[0, FLOOR_Y, 0]}>
      <planeGeometry args={[60, 60]} />
      <meshStandardMaterial color={THEMES[background].floor} roughness={0.95} metalness={0} />
    </mesh>
  );
}

export type BronzeStamp3DProps = {
  className?: string;
  /** Iluminación: HDRI de estudio real o paneles armados a mano. */
  lighting?: StampLighting;
  /** Fondo del escenario: oscuro (como las fotos del taller) o claro. */
  background?: StampBackground;
  /** Vaivén suave de lado a lado cuando el cursor está quieto. */
  autoRotate?: boolean;
  /** Sigue al cursor y permite girarlo arrastrando (incluso darlo vuelta para ver la rosca). */
  interactive?: boolean;
  /**
   * Diseño propio en lugar del logo de Alcohn (p. ej. el vector del pedido de un cliente).
   * La pieza se escala para ocupar el mismo lugar que el sello de Alcohn, sea cual sea su medida.
   */
  design?: StampDesign | null;
  /** Seguir al cursor en toda la página (en el inicio) o solo dentro del recuadro. */
  pointerScope?: 'window' | 'element';
  /**
   * "Qué incluye": el sello armado (varilla y mango), el prisionero y estos accesorios, a escala real.
   * Null: solo el sello.
   */
  kit?: KitAccessory[] | null;
  /** Con `kit`: el pedido no lleva sello (solo accesorios). */
  kitWithoutStamp?: boolean;
};

export default function BronzeStamp3D({
  className,
  lighting = 'hdri-08',
  background = 'dark',
  autoRotate = true,
  interactive = true,
  design = null,
  pointerScope = 'window',
  kit = null,
  kitWithoutStamp = false,
}: BronzeStamp3DProps) {
  const theme = THEMES[background];
  const wrapRef = useRef<HTMLDivElement>(null);
  const pointer = useRef<PointerState>({ x: 0, y: 0, dragging: false, lastMove: 0 });

  // Posición del cursor relativa al centro del sello, en toda la página (−1..1 aprox.).
  useEffect(() => {
    if (!interactive) return;
    const onMove = (e: PointerEvent) => {
      const el = wrapRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const nx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
      const ny = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
      pointer.current.x = Math.tanh(nx * 0.9);
      pointer.current.y = Math.tanh(ny * 0.9);
      pointer.current.lastMove = performance.now();
    };
    const target: Window | HTMLElement | null = pointerScope === 'window' ? window : wrapRef.current;
    if (!target) return;
    target.addEventListener('pointermove', onMove as EventListener, { passive: true });
    return () => target.removeEventListener('pointermove', onMove as EventListener);
  }, [interactive, pointerScope]);

  // Un diseño propio se escala para que su lado largo ocupe lo mismo que el sello de Alcohn.
  const block = stampBlockSize(design);
  const fit = block ? BASE_WIDTH / Math.max(block.width, block.depth) : 1;

  // Centro del sello (entre la cara trasera y la del relieve), para que gire sobre sí mismo.
  const centerY = (RELIEF - BLOCK_THICKNESS) / 2;
  return (
    <div
      ref={wrapRef}
      className={className}
      style={{
        width: '100%',
        height: '100%',
        background: theme.css,
        // Dentro de una página que se scrollea (pointerScope 'element'), el dedo en vertical
        // sigue bajando la página y en horizontal gira el sello.
        touchAction: interactive ? (pointerScope === 'element' ? 'pan-y' : 'none') : 'auto',
      }}
    >
      <Canvas
        shadows="soft"
        dpr={[1, 2]}
        camera={{ position: [0, 1.3, 14.5], fov: 28 }}
        onCreated={({ camera }) => camera.lookAt(0, -0.25, 0)}
        gl={{ antialias: false, toneMapping: THREE.NoToneMapping }}
      >
        <Suspense fallback={null}>
          <Studio lighting={lighting} background={background} />
          <Float speed={1.3} rotationIntensity={0.1} floatIntensity={0.5} floatingRange={[-0.08, 0.08]}>
            <PointerTilt pointer={pointer} idle={autoRotate}>
              <DragRotate pointer={pointer} enabled={interactive}>
                {kit ? (
                  // A escala real (sin `fit`): 1 u = 1 cm para el sello y los accesorios.
                  <KitScene
                    stamp={kitWithoutStamp ? null : <Stamp design={design} />}
                    stampTop={RELIEF}
                    stampBack={-BLOCK_THICKNESS}
                    stampWidth={block ? Math.max(block.width, block.depth) : BASE_WIDTH}
                    accessories={kit}
                  />
                ) : (
                  <group rotation={[TILT, 0, 0]} scale={fit}>
                    <group position={[0, -centerY, 0]}>
                      <Stamp design={design} />
                    </group>
                  </group>
                )}
              </DragRotate>
            </PointerTilt>
          </Float>
          <Floor background={background} />
          <ContactShadows
            position={[0, FLOOR_Y + 0.002, 0]}
            opacity={theme.shadow}
            scale={9}
            blur={2.4}
            far={4}
            resolution={1024}
            color="#000"
          />
          <EffectComposer multisampling={4} enableNormalPass={false}>
            <N8AO aoRadius={0.3} intensity={2.2} distanceFalloff={0.5} quality="high" />
            <Bloom mipmapBlur luminanceThreshold={0.92} luminanceSmoothing={0.2} intensity={theme.bloom} />
            <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
            <Vignette offset={0.3} darkness={theme.vignette} />
          </EffectComposer>
        </Suspense>
      </Canvas>
    </div>
  );
}
