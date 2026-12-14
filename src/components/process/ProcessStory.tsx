'use client';

import { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useMarket } from '@/contexts/MarketContext';
import { marketPath } from '@/lib/markets/paths';
import { getTrustStats } from '@/data/trustStats';
import { ALCOHN_LOGO_PATH } from '@/lib/brand/alcohnLogoPath';
import { prefersReducedMotion } from '@/lib/motion';
import { MachiningRenderer } from './machiningRenderer';
import { whenScrollQuiet } from './scrollQuiet';
import { buildBlueprint } from './blueprint';
import { STAMP_Q, createStampStage } from './stampStage';
import { PROCESS_MATERIALS } from './processMaterials';
import { MOBILE_MARGIN, PAGE_MARGIN, stageGrid } from './stageGrid';
import { renderGuides } from './gridGuides';
import {
  LEATHER_ASPECT,
  LEATHER_LOGO,
  LEATHER_SRC,
  drawMat,
  leatherWidthFor,
  matMargin,
  type Box,
} from './processMat';

// El 3D (three.js) se descarga recién cuando la sección se acerca.
const ProcessStamp3D = dynamic(() => import('./ProcessStamp3D'), { ssr: false });
import {
  BLOCK,
  LOGO_BOX,
  LOGO_CENTER,
  LOGO_TO_ART,
  MM_PER_ART,
  SKETCH,
  SKETCH_MARGIN_X,
  clamp01,
  computeCamera,
  coverScale,
  lerp,
  pathNodes,
  smooth,
  type Camera,
} from './processGeometry';

/**
 * Plantilla para calcar: el boceto con solo el grafito, en claro. Es lo mismo que hacía el filtro
 * SVG `#proc-template` (feColorMatrix), pero calculado una sola vez: un filtro sobre una imagen que
 * se mueve con la cámara se recalcula en cada cuadro, y en el celular eso traba el scroll.
 */
async function bakeTemplate(src: string): Promise<string | null> {
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = src;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0);
    const data = ctx.getImageData(0, 0, c.width, c.height);
    const d = data.data;
    for (let i = 0; i < d.length; i += 4) {
      // Misma matriz que el filtro: color fijo y alfa según cuán oscuro es el pixel.
      const a = -0.6378 * (d[i] / 255) - 2.1456 * (d[i + 1] / 255) - 0.2166 * (d[i + 2] / 255) + 1.75;
      d[i] = 219; // 0,86
      d[i + 1] = 214; // 0,84
      d[i + 2] = 204; // 0,80
      d[i + 3] = Math.round(Math.max(0, Math.min(1, a)) * 255);
    }
    ctx.putImageData(data, 0, 0);
    const blob = await new Promise<Blob | null>((res) => c.toBlob(res, 'image/png'));
    // Devuelve la memoria del lienzo ya (Safari limita la de todos los lienzos de la página).
    c.width = c.height = 0;
    return blob ? URL.createObjectURL(blob) : null;
  } catch {
    return null;
  }
}

/*
 * Historia del proceso con el scroll (reemplaza "Lo que hacemos en Alcohn").
 * Un escenario fijo a pantalla completa y, debajo, una pista alta: el avance del scroll
 * por la pista (0–1) maneja todo. Etapas:
 *   dibujo a lápiz → digitalización (escaneo) → trazado del vector → relleno →
 *   bloque de bronce → desbaste con fresa CNC → sello terminado.
 */

/** Tramos del avance (0–1). */
const T = {
  logo: 0.04, // empieza "Tu logo"
  vector: 0.115, // empieza "Vector": escaneo
  scanEnd: 0.185,
  traceStart: 0.15, // el trazado arranca con el escaneo a mitad de camino
  traceEnd: 0.32,
  fillEnd: 0.365,
  blueprint: 0.38, // el vector pasa a ser el plano del sello (blueprint)
  bpDone: 0.45, // plano completo
  machining: 0.485, // empieza "Mecanizado": se va el plano, queda el contorno del logo
  blockStart: 0.495, // el bronce crece debajo del contorno
  blockEnd: 0.54,
  vectorOut: 0.565, // recién con el bloque completo se va el contorno
  cutStart: 0.575,
  cutEnd: 0.68,
  stamp: 0.7, // empieza "Tu sello": el 3D sobre negro; se da vuelta, presiona el cuero y se va
  stampEnd: 0.87, // fin del tramo del sello (q = 1)
  final: 0.85, // el sello sale y queda el cuero marcado: se eligen materiales
  outro: 0.905, // salen el cuero y las cajas
  strip: 0.92, // el mat se recorta de arriba y de abajo hasta ser una tira
  stats: 0.94, // entran los indicadores en la tira
  // De 0,92 a 1 la tira queda quieta mientras la sección siguiente sube por encima del negro de abajo.
};

type StepId = 'intro' | 'logo' | 'vector' | 'blueprint' | 'machining' | 'stamp' | 'final' | 'strip';

/**
 * `card`: desde cuándo se ve la tarjeta de la etapa (por defecto, desde que empieza). Entre el
 * comienzo de la etapa y `card` no hay tarjeta: la anterior ya se fue y la nueva entra recién en el
 * cuadro que la explica (así la transición queda limpia).
 */
const STEP_RANGES: { id: StepId; from: number; to: number; card?: number }[] = [
  { id: 'intro', from: 0, to: T.logo },
  // La tarjeta del vector entra cuando el escaneo ya va por la mitad (empieza el trazado).
  { id: 'logo', from: T.logo, to: T.traceStart },
  { id: 'vector', from: T.traceStart, to: T.blueprint },
  // El plano: cuando el azul ya cubre todo.
  { id: 'blueprint', from: T.blueprint, to: T.machining, card: T.blueprint + 0.03 },
  // El mecanizado: cuando el bloque de bronce ya terminó de crecer.
  { id: 'machining', from: T.machining, to: T.stamp, card: T.blockEnd },
  // El sello: cuando ya se puede girar con el mouse.
  { id: 'stamp', from: T.stamp, to: T.final, card: T.stamp + STAMP_Q.drag[0] * (T.stampEnd - T.stamp) },
  { id: 'final', from: T.final, to: T.outro },
  { id: 'strip', from: T.outro, to: 1.01 },
];

/** Riel de pasos: el 02 abarca el vector y el plano. */
const RAIL = [
  { id: 'logo', number: '01', label: 'Tu logo', from: T.logo, to: T.traceStart },
  { id: 'vector', number: '02', label: 'Vector y plano', from: T.traceStart, to: T.machining },
  { id: 'machining', number: '03', label: 'Mecanizado', from: T.machining, to: T.stamp },
  { id: 'stamp', number: '04', label: 'Tu sello', from: T.stamp, to: T.final },
] as const;

/**
 * Cámara: el logo (y después el bloque y el sello) queda siempre en el centro de la pantalla y
 * del mismo tamaño en todo el recorrido. El tamaño es el que entra entre el texto (izquierda) y
 * el riel de pasos (derecha) en desktop.
 */
function cameraFor(p: number, width: number, height: number): { cam: Camera; paper: number } {
  const k = coverScale(width, height);
  const grid = stageGrid(width, height);
  const desktop = grid.desktop;
  let fit: number;
  if (desktop) {
    // Retícula: el bloque mide 8 módulos de alto (de la línea de cuelgue, centro − 4, a centro + 4)
    // y ~10,5 de ancho, dentro del campo central (12): queda lugar para cotas y marcas de corte.
    fit = Math.min((8 * grid.cell) / (BLOCK.h * k), (10.6 * grid.cell) / (BLOCK.w * k));
  } else {
    const room = width - MOBILE_MARGIN * 2;
    const fitLogo = Math.min((0.84 * room) / (LOGO_BOX.w * k), (0.56 * height) / (LOGO_BOX.h * k));
    const fitBlock = Math.min((0.96 * room) / (BLOCK.w * k), (0.6 * height) / (BLOCK.h * k));
    fit = Math.min(fitLogo, fitBlock, 1.45);
  }
  // Con la hoja a la vista, el zoom no baja de 1 para que el papel cubra toda la pantalla.
  const paper = 1 - smooth(T.scanEnd, T.scanEnd + 0.05, p);
  // Desktop: con la hoja a la vista, el zoom también lleva la línea roja de margen al medio de la
  // margen de la página (10 px). Así el texto usa el mismo margen que en las demás etapas (col 1)
  // y la línea nunca cruza una letra.
  const marginZoom = desktop
    ? (grid.cx - PAGE_MARGIN / 2) / (LOGO_CENTER.x - SKETCH_MARGIN_X) / k
    : 0;
  const zoom = lerp(fit, Math.max(fit, 1, marginZoom), paper);
  // En celular el texto va abajo: el "centro" es el espacio libre de arriba. Ahí no se corrige el
  // borde del papel (quedaría corriéndose); lo que no cubre queda debajo de la caja de texto.
  const cam = desktop
    ? computeCamera(width, height, zoom, 0.5, 0.5, paper)
    : computeCamera(width, height, zoom, 0.5, 0.36, 0);
  return { cam, paper };
}

/** Con movimiento reducido, cada etapa se muestra quieta en su estado final. */
function snapProgress(p: number) {
  if (p < T.vector) return 0.1;
  if (p < T.blueprint) return T.fillEnd;
  if (p < T.machining) return T.bpDone + 0.01;
  if (p < T.stamp) return T.cutEnd;
  if (p < T.outro) return T.stampEnd;
  return 1;
}


type ProcessStoryProps = {
  designHref: string;
  designLabel: string;
  casesHref: string;
  /** Ya no se usa en la historia (el cierre deja dos acciones); queda por compatibilidad. */
  aboutHref?: string;
};

export default function ProcessStory({ designHref, designLabel, casesHref }: ProcessStoryProps) {
  const { market } = useMarket();
  const stats = getTrustStats(market);
  const trackRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<SVGSVGElement>(null);
  const stamp3dRef = useRef<HTMLDivElement>(null);
  const stampStage = useRef(createStampStage());
  const [show3D, setShow3D] = useState(false);
  // Cierre: material que está al frente (0 = el cuero que presiona el sello).
  const [material, setMaterial] = useState(0);
  const materialRef = useRef(0);
  materialRef.current = material;
  const activeMaterial = PROCESS_MATERIALS[material];
  const N_MAT = PROCESS_MATERIALS.length;
  /**
   * Tira de materiales: también se recorre de costado (deslizar con el dedo, o scroll horizontal del
   * trackpad / mouse). Un deslizamiento no cuenta como toque: no abre la ficha.
   */
  const swipeStart = useRef<{ x: number; y: number } | null>(null);
  const swipedAt = useRef(0);
  const wheelAt = useRef(0);
  const stepMaterial = (dir: 1 | -1) => setMaterial((m) => (m + dir + PROCESS_MATERIALS.length) % PROCESS_MATERIALS.length);
  /** Vuelve a ubicar los textos del cierre (y a abrir el mat) cuando cambia el material. */
  const repaintClosing = useRef<(() => void) | null>(null);
  useEffect(() => {
    repaintClosing.current?.();
  }, [material]);

  useEffect(() => {
    const track = trackRef.current;
    const stage = stageRef.current;
    const svg = svgRef.current;
    const canvas = canvasRef.current;
    const overlay = overlayRef.current;
    if (!track || !stage || !svg || !canvas || !overlay) return;

    const q = <T extends Element>(sel: string) => stage.querySelector<T>(sel)!;
    const qa = <T extends Element>(sel: string) => Array.from(stage.querySelectorAll<T>(sel));

    const paperG = q<SVGGElement>('[data-paper]');
    const digitalG = q<SVGGElement>('[data-digital]');
    const templateG = q<SVGGElement>('[data-template]');
    const scanClip = q<SVGRectElement>('[data-scan-clip]');
    const scanLine = q<SVGGElement>('[data-scan-line]');
    const vectorG = q<SVGGElement>('[data-vector]');
    const outline = q<SVGPathElement>('[data-outline]');
    const fill = q<SVGPathElement>('[data-fill]');
    const nodesG = q<SVGGElement>('[data-nodes]');
    const bbox = q<SVGGElement>('[data-bbox]');
    const bboxRect = q<SVGRectElement>('[data-bbox-rect]');
    const dimW = q<SVGTextElement>('[data-dim-w]');
    const dimH = q<SVGTextElement>('[data-dim-h]');
    const cross = q<SVGGElement>('[data-cross]');
    const crossH = q<SVGLineElement>('[data-cross-h]');
    const crossV = q<SVGLineElement>('[data-cross-v]');
    const crossDot = q<SVGRectElement>('[data-cross-dot]');
    const hud = q<HTMLElement>('[data-hud]');
    const guides = q<HTMLElement>('[data-grid-guides]');
    const bpGroup = q<SVGGElement>('[data-blueprint]');
    const bpBg = q<HTMLElement>('[data-bp-bg]');
    let bpParts: SVGGraphicsElement[] = [];
    const matLayer = q<HTMLElement>('[data-mat-layer]');
    const matCanvas = q<HTMLCanvasElement>('[data-mat]');
    const matPlain = q<HTMLCanvasElement>('[data-mat-plain]');
    const leatherCanvas = q<HTMLElement>('[data-leather]');
    const textBox = q<HTMLElement>('[data-text-box]');
    const matFinal = q<HTMLCanvasElement>('[data-mat-final]');
    const dragHint = q<HTMLElement>('[data-drag-hint]');
    const closing = q<HTMLElement>('[data-closing]');
    const clTitle = q<HTMLElement>('[data-cl-title]');
    const clNote = q<HTMLElement>('[data-cl-note]');
    const clBuy = q<HTMLElement>('[data-cl-buy]');
    const clCorners = qa<HTMLElement>('[data-cl-corner]');
    const seal = q<HTMLElement>('[data-warranty]');
    const introTitle = q<HTMLElement>('[data-intro-title]');
    const introCopy = q<HTMLElement>('[data-intro-copy]');
    const introCorners = qa<HTMLElement>('[data-intro-corner]');
    const finalCard = q<HTMLElement>('.process-card[data-step="final"]');
    const stripEdges = q<HTMLElement>('[data-strip-edges]');
    const stripBg = q<HTMLElement>('[data-strip-bg]');
    const statCells = qa<HTMLElement>('[data-stat-cell]');
    const stripEl = q<HTMLElement>('[data-strip]');
    const stripInner = q<HTMLElement>('[data-strip-inner]');
    /** Alto de la tira final de indicadores (en celular van de a dos por fila). */
    const stripHeight = () => (width < 640 ? 236 : 196);
    const steps = qa<HTMLElement>('[data-step]');
    const stepTitle = q<HTMLElement>('[data-step-title]');
    const stepNum = q<HTMLElement>('[data-st-num]');
    const stepName = q<HTMLElement>('[data-st-name]');
    const stepSegs = qa<HTMLElement>('[data-st-seg]');

    const reduced = prefersReducedMotion();
    const renderer = new MachiningRenderer(canvas, ALCOHN_LOGO_PATH);
    const totalLen = outline.getTotalLength();
    outline.style.strokeDasharray = String(totalLen);
    const nodes = pathNodes(ALCOHN_LOGO_PATH);
    const NS = 'http://www.w3.org/2000/svg';
    const nodeEls = nodes.map(() => {
      const r = document.createElementNS(NS, 'rect');
      r.setAttribute('width', '7');
      r.setAttribute('height', '7');
      r.setAttribute('class', 'process-node');
      nodesG.appendChild(r);
      return r;
    });

    let width = 0;
    let height = 0;
    let target = 0;
    let shown = -1;
    let lastTime = performance.now();
    let raf = 0;
    let visible = false;
    let activeStep = '';
    let activeCard = '';

    /*
     * Posición de la pista en la página. Se mide solo cuando cambia el layout (no en cada cuadro):
     * así el avance sale de window.scrollY sin obligar al navegador a recalcular el layout.
     */
    let trackTop = 0;
    let travel = 0;
    let stickyTop = 0;
    const measure = () => {
      const rect = track.getBoundingClientRect();
      trackTop = rect.top + window.scrollY;
      travel = rect.height - stage.offsetHeight;
      stickyTop = parseFloat(getComputedStyle(stage).top) || 0;
    };

    const readProgress = () =>
      // Mientras el escenario está fijo, su distancia al inicio de la pista es lo recorrido.
      travel > 0 ? clamp01((window.scrollY - trackTop + stickyTop) / travel) : 0;

    const resize = () => {
      width = stage.clientWidth;
      height = stage.clientHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, width < 768 ? 1.5 : 2);
      const end = cameraFor(1, width, height).cam;
      renderer.resize(width, height, dpr, end.a);
      svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
      overlay.setAttribute('viewBox', `0 0 ${width} ${height}`);
      scanClip.setAttribute('width', String(width));
      closingDirty = true;
      // La sección siguiente sube por encima del negro que queda debajo de la tira.
      const section = track.parentElement;
      if (section) section.style.marginBottom = `${-((height - stripHeight()) / 2)}px`;
      syncBackgroundGrid();
      const center = cameraFor(T.stamp, width, height).cam;
      const snapped = snapBoxes(
        center.a * (BLOCK.x + BLOCK.w / 2) + center.e,
        center.a * (BLOCK.y + BLOCK.h / 2) + center.f,
        leatherSize()
      );
      // El plano se arma con la cámara del paso (es fija: el logo siempre al centro) y usa los
      // huecos que dejan la caja de texto y el riel para las demás vistas.
      buildBlueprint(bpGroup, {
        width,
        height,
        cam: cameraFor(T.blueprint, width, height).cam,
        text: snapped?.text,
        rail: snapped?.right,
        band: snapped?.band,
        // Celular: el corte A-A usa el lugar entre la planta y la tarjeta del plano.
        free: snapped
          ? undefined
          : { bottom: height - 16 - (q<HTMLElement>('.process-card[data-step="blueprint"]').offsetHeight || 220) - 14 },
      });
      bpParts = Array.from(bpGroup.querySelectorAll<SVGGraphicsElement>('[data-bp]'));
      drawGuides(); // después de ubicar las cajas: las guías usan sus ejes
      measure();
      shown = -1; // fuerza un repintado
    };

    /* Cierre: mat de diseño + cuero marcado. Se pinta una vez (y al cambiar el tamaño). */
    const photo = new Image();
    photo.decoding = 'async';
    let photoReady = false;
    let closingDirty = true;
    /**
     * Cajas de texto (desktop) alineadas a la grilla del mat: los bordes caen sobre líneas de la
     * grilla y las esquinas sobre cruces. Se miden con su tamaño natural y se agrandan hasta la
     * línea siguiente.
     */
    /**
     * Los fondos con grilla (pantalla digital del vector y plano azul) usan la misma retícula que el
     * layout: línea fina en cada módulo y línea marcada cada 4, con origen en el centro del escenario.
     */
    const syncBackgroundGrid = () => {
      const g = stageGrid(width, height);
      const mod = (v: number, m: number) => ((v % m) + m) % m;
      const major = 4 * g.cell;
      const ox = mod(g.cx, g.cell);
      const oy = mod(g.cy, g.cell);
      const oX = mod(g.cx, major);
      const oY = mod(g.cy, major);
      stage.style.setProperty('--grid-cell', `${g.cell}px`);
      stage.style.setProperty('--grid-major', `${major}px`);
      stage.style.setProperty('--grid-ox', `${ox}px`);
      stage.style.setProperty('--grid-oy', `${oy}px`);
      stage.style.setProperty('--grid-major-ox', `${oX}px`);
      stage.style.setProperty('--grid-major-oy', `${oY}px`);
      const minor = svg.querySelector<SVGPatternElement>('#proc-grid-minor');
      const majorP = svg.querySelector<SVGPatternElement>('#proc-grid-major');
      const setPattern = (p: SVGPatternElement | null, size: number, x: number, y: number) => {
        if (!p) return;
        p.setAttribute('width', String(size));
        p.setAttribute('height', String(size));
        p.setAttribute('x', String(x));
        p.setAttribute('y', String(y));
        p.querySelector('path')?.setAttribute('d', `M${size} 0H0V${size}`);
      };
      setPattern(minor, g.cell, ox, oy);
      setPattern(majorP, major, oX, oY);
    };

    /** Guías de la retícula (con ?grid en la URL o la tecla G), con el porqué de cada decisión. */
    let guidesOn = new URLSearchParams(window.location.search).has('grid');
    let introAxis: number | undefined;
    let goldenOn = false;
    const drawGuides = () => {
      guides.style.display = guidesOn ? '' : 'none';
      if (!guidesOn) return;
      renderGuides(guides, width, height, activeStep, goldenOn, introAxis);
    };
    const onKey = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (key !== 'g' && key !== 'h') return;
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return;
      if (key === 'h') {
        if (!guidesOn) return;
        goldenOn = !goldenOn;
      } else guidesOn = !guidesOn;
      drawGuides();
    };
    window.addEventListener('keydown', onKey);

    /** Tamaño del cuero: alto de un número par de celdas, así su borde cae sobre líneas de la grilla. */
    const leatherSize = () => {
      const g = stageGrid(width, height);
      // Desktop: el cuero mide 8 módulos de alto, como el bloque (cuelga de la misma línea).
      if (g.desktop) return { w: 8 * g.cell * LEATHER_ASPECT, h: 8 * g.cell };
      const h0 = leatherWidthFor(width, height) / LEATHER_ASPECT;
      const h = Math.max(4, Math.round(h0 / g.cell / 2) * 2) * g.cell;
      return { w: h * LEATHER_ASPECT, h };
    };

    /**
     * Desktop: las cajas se alinean a la grilla del mat (bordes sobre líneas). La caja de texto va a la
     * izquierda o a la derecha según la etapa (alterna en cada cambio): las tarjetas de la derecha se
     * corren con --flip. A la derecha, en el cierre, van el texto vertical y la ficha técnica.
     */
    /**
     * Entrada (desktop), en diagonal: el título abajo a la izquierda y el texto arriba a la derecha;
     * las otras dos esquinas llevan un detalle chico. El dibujo queda solo en el campo central.
     * - Eje izquierdo: col 1, el mismo margen de todas las etapas. La línea roja de la hoja cae en el
     *   medio de la columna de margen (lo resuelve el zoom de cameraFor), como en un cuaderno.
     * - Cuerpo del título = 1 módulo; su ancho no pasa de 8 módulos (si no entra, se achica).
     * - Abajo: la última línea de módulo con un módulo libre hasta el borde. Arriba: la banda superior.
     */
    const layoutIntro = (g: ReturnType<typeof stageGrid>) => {
      const { cell } = g;
      // Mismo margen que todas las etapas: col 1. La cámara lleva la línea roja al medio del margen.
      const x = g.left.x;
      introAxis = x;
      const bottom = g.cy + Math.floor((height - cell - g.cy) / cell) * cell;
      // Arriba: la banda superior, la misma línea que el contador de pasos (arriba a la izquierda).
      const top = g.topLine(12);
      introTitle.style.left = `${x}px`;
      introTitle.style.width = `${8 * cell}px`;
      introTitle.style.setProperty('--intro-size', `${cell}px`);
      const h = introTitle.querySelector<HTMLElement>('.process-intro__h');
      if (h) {
        // Achica el cuerpo si la palabra más larga no entra en los 8 módulos.
        let size = cell;
        while (size > 28 && h.scrollWidth > 8 * cell + 1) {
          size -= 2;
          introTitle.style.setProperty('--intro-size', `${size}px`);
        }
      }
      introTitle.style.top = `${bottom - introTitle.getBoundingClientRect().height}px`;
      // Texto: cuelga de la primera línea en la columna derecha (col 24), 7 módulos de medida.
      Object.assign(introCopy.style, { left: `${g.right.x}px`, top: `${top}px`, width: `${7 * cell}px` });
      for (const el of introCorners) {
        const r = el.getBoundingClientRect();
        if (el.dataset.introCorner === 'tl') Object.assign(el.style, { left: `${x}px`, top: `${top}px` });
        // Abajo a la derecha sube un módulo: ahí está el botón de WhatsApp. Anclado por la derecha:
        // si la fuente carga después y el ancho cambia, no se sale de la pantalla.
        else
          Object.assign(el.style, {
            left: 'auto',
            right: `${width - (g.right.x + g.right.w)}px`,
            top: `${bottom - cell - r.height}px`,
          });
      }
    };

    /**
     * Tira final: el mat no dibuja líneas donde va cada indicador (quedan las cruces del borde).
     * - Desktop: 4 cajas de 8 módulos, una al lado de la otra, de margen a margen (cols 1–33).
     * - Celular: 2 × 2, cada caja de media pantalla menos el margen (módulos enteros).
     * Alto: las filas justas para el número y el texto, centradas en la línea más cercana al eje
     * de la tira (la tira va en el medio del escenario; el mat está anclado al centro del cuero).
     */
    let statBoxes: Box[] = [];
    /** Celular: cajas del nombre y el uso del material en el cierre. */
    let mobileClosingBoxes: Box[] = [];
    /** Celular: cuánto baja la foto en el cierre para repartir el aire (ver snapBoxes). */
    let mobileDy = 0;
    /** Celular: escala de la foto en el cierre, para que llene sus filas (desktop: 80 %). */
    let mobileStripScale = 0.8;
    const layoutStats = (g: ReturnType<typeof stageGrid>, cols: 2 | 4, matCy: number) => {
      const { cell } = g;
      Object.assign(stripEl.style, { inset: '0', top: '0', transform: 'none', padding: '0' });
      Object.assign(stripInner.style, { display: 'block', position: 'relative', height: '100%', padding: '0' });
      const statH = Math.max(
        ...statCells.map((el) => {
          const kids = Array.from(el.children).map((c) => c.getBoundingClientRect());
          return kids.length ? kids[kids.length - 1].bottom - kids[0].top : 0;
        })
      );
      const rows = Math.min(cols === 4 ? 3 : 4, Math.max(1, Math.ceil((statH + 0.6 * cell) / cell)));
      const axis = matCy + Math.round((height / 2 - matCy) / cell) * cell;
      const perRow = cols === 4 ? 4 : 2;
      const nRows = statCells.length / perRow;
      const top0 = axis - Math.floor((nRows * rows) / 2) * cell; // siempre sobre una línea
      const w = cols === 4 ? 8 * cell : Math.floor((width / 2 - MOBILE_MARGIN) / cell) * cell;
      const x0 = cols === 4 ? g.col(1) : g.cx - w;
      statBoxes = statCells.map((el, i) => {
        const box: Box = {
          x: x0 + (i % perRow) * w,
          y: top0 + Math.floor(i / perRow) * rows * cell,
          w,
          h: rows * cell,
        };
        Object.assign(el.style, {
          position: 'absolute',
          left: `${box.x}px`,
          top: `${box.y}px`,
          width: `${box.w}px`,
          height: `${box.h}px`,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
        });
        return box;
      });
    };

    const snapBoxes = (cx: number, cy: number, leather: { w: number; h: number }) => {
      for (const el of [textBox, stepTitle, hud, clTitle, clNote, clBuy, seal, ...clCorners, introTitle, introCopy, ...introCorners, stripEl, stripInner])
        el.removeAttribute('style');
      // Las celdas de la tira guardan su opacidad y su movimiento (los maneja el dibujo).
      for (const el of statCells)
        for (const k of ['position', 'left', 'top', 'width', 'height', 'display', 'flexDirection', 'justifyContent'] as const)
          el.style[k] = '';
      const g = stageGrid(width, height);
      mobileDy = 0;
      if (!g.desktop) {
        /*
         * Celular, cierre, armado por filas enteras del mat (de línea a línea): de arriba hacia
         * abajo, el nombre del material, la foto, el botón de compra, el uso y el bloque final
         * (título + botones). Cada texto va centrado en su caja (el mat se abre: sin líneas) y entre
         * dos cajas queda siempre la fila de cruces que comparten, así nada se pisa ni cae sobre
         * una cruz. Las filas que sobran se reparten como aire entre los grupos. Si no entra todo
         * (pantallas bajas), primero se achica la foto y después se saca el uso.
         * La foto baja `mobileDy` y se escala a su alto al entrar el cierre.
         */
        const { cell } = g;
        const frameTop = matMargin(width);
        const frameBottom = height - matMargin(width);
        // Columnas: de la primera línea adentro del margen a la última; el texto, a 0,75 módulo.
        const bx1 = cx - Math.floor((cx - MOBILE_MARGIN) / cell) * cell;
        const bx2 = cx + Math.floor((cx - MOBILE_MARGIN) / cell) * cell;
        const inset = 0.75 * cell;
        textBox.style.setProperty('--final-pad-m', `${bx1 + inset - MOBILE_MARGIN}px`);
        Object.assign(clNote.style, { left: `${bx1 + inset}px`, width: `${bx2 - bx1 - 2 * inset}px` });
        const fh = finalCard.offsetHeight;
        const th = clTitle.getBoundingClientRect().height;
        const tw = clTitle.getBoundingClientRect().width;
        const nh = clNote.getBoundingClientRect().height;
        const bh = clBuy.getBoundingClientRect().height;
        const bw = clBuy.getBoundingClientRect().width;

        // Filas disponibles: de la primera línea adentro del marco a la última.
        const lineTop = cy - Math.floor((cy - frameTop - 4) / cell) * cell;
        const lineBot = cy + Math.floor((frameBottom - 4 - cy) / cell) * cell;
        const rowsTotal = Math.round((lineBot - lineTop) / cell);
        /** Filas para un texto de alto `h`, con un poco de aire arriba y abajo. */
        const rowsFor = (h: number) => Math.max(1, Math.ceil((h + 0.25 * cell) / cell));
        const nName = rowsFor(th);
        const nNote = rowsFor(nh);
        const nFinal = rowsFor(fh);
        // La foto y su botón de compra son un grupo: la foto toma el alto que queda (hasta el 80 %
        // del cuero de la presión), con un cuarto de módulo de aire arriba y abajo.
        const buyGap = 12;
        const photoFor = (rows: number) => rows * cell - 0.5 * cell - buyGap - bh;
        const maxPhoto = 0.8 * leather.h;
        const minPhoto = 2.2 * cell;
        let showNote = true;
        let nGroup = rowsTotal - nName - nNote - nFinal;
        if (photoFor(nGroup) < minPhoto) {
          showNote = false; // pantalla baja: el uso del material queda en su ficha
          nGroup = rowsTotal - nName - nFinal;
        }
        while (nGroup > 1 && photoFor(nGroup - 1) >= maxPhoto) nGroup -= 1;
        nGroup = Math.max(1, nGroup);
        const photoH = Math.max(cell * 0.75, Math.min(maxPhoto, photoFor(nGroup)));
        if (!showNote) clNote.style.display = 'none';

        // Aire que sobra: arriba, después del grupo de la foto, después del uso y abajo.
        const spare = Math.max(0, rowsTotal - nName - nGroup - (showNote ? nNote : 0) - nFinal);
        const slots = showNote ? [1, 2, 0, 3] : [1, 0, 3];
        const gap = [0, 0, 0, 0];
        for (let i = 0; i < spare; i += 1) gap[slots[i % slots.length]] += 1;
        let row = lineTop + gap[0] * cell;
        const take = (n: number) => {
          const top = row;
          row += n * cell;
          return top;
        };
        const nameTop = take(nName);
        const groupTop = take(nGroup);
        row += gap[1] * cell;
        const noteTop = showNote ? take(nNote) : row;
        row += showNote ? gap[2] * cell : 0;
        const boxTop = take(nFinal);

        // Dentro del grupo: foto y botón centrados en sus filas.
        const contentTop = groupTop + (nGroup * cell - (photoH + buyGap + bh)) / 2;
        const buyTop = contentTop + photoH + buyGap;
        mobileStripScale = photoH / leather.h;
        mobileDy = contentTop + photoH / 2 - cy;

        Object.assign(clTitle.style, { left: `${cx - tw / 2}px`, top: `${nameTop + (nName * cell - th) / 2}px` });
        Object.assign(clBuy.style, { left: `${cx - bw / 2}px`, top: `${buyTop}px` });
        clNote.style.top = `${noteTop + (nNote * cell - nh) / 2}px`;
        const textTop = boxTop + (nFinal * cell - fh) / 2;
        textBox.style.setProperty('--final-dy-m', `${textTop - (height - MOBILE_MARGIN - fh)}px`);

        // Cajas del mat: de línea a línea en alto; a lo ancho, hasta las líneas que encierran el texto.
        const span = (left: number, w: number) => {
          const m = 0.3 * cell;
          const x1 = Math.max(bx1, cx + Math.floor((left - m - cx) / cell) * cell);
          const x2 = Math.min(bx2, cx + Math.ceil((left + w + m - cx) / cell) * cell);
          return { x: x1, w: x2 - x1 };
        };
        const wide = { x: bx1, w: bx2 - bx1 };
        // El botón: de la línea de arriba a la de abajo que lo encierran (sin cruces que asomen).
        const buyY1 = cy + Math.floor((buyTop - 4 - cy) / cell) * cell;
        const buyY2 = cy + Math.ceil((buyTop + bh + 4 - cy) / cell) * cell;
        mobileClosingBoxes = [
          { ...span(cx - tw / 2, tw), y: nameTop, h: nName * cell },
          { ...span(cx - bw / 2, bw), y: buyY1, h: buyY2 - buyY1 },
          ...(showNote ? [{ ...wide, y: noteTop, h: nNote * cell }] : []),
          { ...wide, y: boxTop, h: nFinal * cell },
        ];
        layoutStats(g, 2, cy);        return null;
      }
      const { cell } = g;
      const cells = (v: number) => Math.max(1, Math.ceil(v / cell - 0.15)) * cell;
      const place = (el: HTMLElement, x: number, y: number, w: number, h: number): Box => {
        Object.assign(el.style, {
          left: `${x}px`,
          top: `${y}px`,
          width: `${w}px`,
          height: `${h}px`,
          right: 'auto',
          bottom: 'auto',
          transform: 'none',
        });
        return { x, y, w, h };
      };
      textBox.style.width = `${g.left.w}px`;
      const tn = textBox.getBoundingClientRect();
      // Línea de cuelgue: el borde de arriba del objeto (centro − 4 módulos). De ella cuelgan las
      // tarjetas y la ficha del cierre; las tarjetas miden 8 módulos de ancho y como mínimo 8 de alto.
      const hang = cy - 4 * cell;
      const th = Math.max(8 * cell, cells(tn.height));
      const text = place(textBox, g.left.x, hang, g.left.w, th);
      const right: Box = { x: g.right.x, y: text.y, w: g.right.w, h: th };
      textBox.style.setProperty('--flip', `${right.x - text.x}px`);

      // Banda superior: el título de etapa cuelga de la primera línea, sobre el eje de la col 2;
      // los datos técnicos, de la misma línea, terminan en el borde de la columna derecha (col 31).
      const band = g.topLine(12);
      Object.assign(stepTitle.style, { left: `${g.left.x}px`, top: `${band}px` });
      Object.assign(hud.style, { left: 'auto', right: `${width - (g.right.x + g.right.w)}px`, top: `${band}px` });

      const base = cy + 4 * cell;
      const frameBottom = height - matMargin(width);
      const natural = (el: HTMLElement) => {
        const c = el.cloneNode(true) as HTMLElement;
        c.style.cssText = `position:absolute;visibility:hidden;height:auto;width:${el.getBoundingClientRect().width}px`;
        el.parentElement?.appendChild(c);
        const h = c.getBoundingClientRect().height;
        c.remove();
        return h;
      };

      layoutIntro(g);

      // Sello del 04: la tarjeta repite la izquierda (como el 03) y la garantía va debajo, en la
      // franja inferior de la misma columna.
      Object.assign(seal.style, { left: `${g.left.x}px`, top: `${hang}px`, width: `${g.left.w}px` });
      seal.style.setProperty('--seal-row', `${2 * cell}px`);
      const stampCol: Box = { x: g.left.x, y: hang, w: g.left.w, h: 8 * cell };

      /*
       * Cierre. Cada texto ocupa la menor cantidad de filas enteras de módulos que lo contiene (con
       * un respiro mínimo de 0,1 módulo arriba y abajo) y va centrado en ellas. A los costados se
       * mantiene el margen de 0,4 módulo antes de redondear a la línea.
       */
      const rowsFor = (h: number) => Math.max(1, Math.ceil((h + 0.2 * cell) / cell));
      const rowBox = (x0: number, w0: number, top: number, n: number): Box => {
        const m = 0.4 * cell;
        const x1 = g.x0 + Math.floor((x0 - m - g.x0) / cell) * cell;
        const x2 = g.x0 + Math.ceil((x0 + w0 + m - g.x0) / cell) * cell;
        return { x: x1, y: top, w: x2 - x1, h: n * cell };
      };
      /** Centro vertical del texto dentro de su caja. */
      const midTop = (box: Box, h: number) => box.y + (box.h - h) / 2;
      // Última línea del marco del mat (sin respiro extra: la caja termina en el marco y el texto,
      // centrado, queda separado de la regla).
      const frameLine = cy + Math.floor((frameBottom - cy) / cell) * cell;

      // Título y botones: abajo a la izquierda, en las filas que terminan en el marco.
      const finalH = natural(finalCard);
      // Las filas justas para el texto (sin una fila vacía arriba), centrado en ellas.
      const nFinal = Math.ceil((finalH + 0.15 * cell) / cell);
      const finalText = rowBox(g.left.x, g.left.w, frameLine - nFinal * cell, nFinal);
      textBox.style.setProperty('--final-dy', `${midTop(finalText, finalH) - hang}px`);
      // Nombre del material: centrado, en las filas que terminan en la línea de cuelgue (la tira,
      // achicada al 80 %, empieza 0,8 módulo más abajo: queda mat entre el nombre y la foto).
      const tr = clTitle.getBoundingClientRect();
      const nTitle = rowsFor(tr.height);
      const titleBox = rowBox(cx - tr.width / 2, tr.width, hang - nTitle * cell, nTitle);
      Object.assign(clTitle.style, { left: `${cx - tr.width / 2}px`, top: `${midTop(titleBox, tr.height)}px` });
      // Nota: en las 2 filas que empiezan en la primera línea debajo de la foto, 8 módulos de ancho.
      const stripBottom = cy + 0.8 * 4 * cell;
      const noteTop = cy + Math.ceil((stripBottom - cy) / cell) * cell;
      Object.assign(clNote.style, { left: `${cx - 4 * cell}px`, width: `${8 * cell}px` });
      const nh = clNote.getBoundingClientRect().height;
      const noteBox = rowBox(cx - 4 * cell, 8 * cell, noteTop, Math.max(2, rowsFor(nh)));
      clNote.style.top = `${midTop(noteBox, nh)}px`;
      // Esquinas: arriba desde la banda; abajo a la derecha, en una sola fila: la primera de la nota
      // (lejos del botón de WhatsApp).
      const corner: Box[] = [];
      for (const el of clCorners) {
        const r = el.getBoundingClientRect();
        const pos = el.dataset.clCorner;
        const x = pos === 'tl' ? g.left.x : g.right.x + g.right.w - r.width;
        const n = rowsFor(r.height);
        const top = pos === 'br' ? noteBox.y : band;
        const box = rowBox(x, r.width, top, n);
        Object.assign(el.style, { left: `${x}px`, top: `${midTop(box, r.height)}px` });
        corner.push(box);
      }
      layoutStats(g, 4, cy);
      return { text, right, band, stampCol, closingBoxes: [finalText, titleBox, noteBox, ...corner] };
    };

    const paintClosing = () => {
      if (!photoReady || !width) return;
      closingDirty = false;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cam = cameraFor(T.stamp, width, height).cam;
      const cx = cam.a * (BLOCK.x + BLOCK.w / 2) + cam.e;
      const cy = cam.a * (BLOCK.y + BLOCK.h / 2) + cam.f;
      const leather = leatherSize();
      const snapped = snapBoxes(cx, cy, leather);
      // Zonas sin líneas. Durante el 04: la columna derecha (tarjeta + garantía). En el cierre: el
      // título con los botones, el nombre del material, la nota y las esquinas (mat que se funde encima).
      drawMat(matCanvas, { width, height, cx, cy, boxes: snapped ? [snapped.stampCol] : [] }, dpr);
      drawMat(matFinal, { width, height, cx, cy, boxes: snapped ? snapped.closingBoxes : mobileClosingBoxes }, dpr);
      // El mismo mat sin las cajas: aparece cuando salen los textos.
      // Con las cajas de los indicadores abiertas (la tira final usa este mat).
      drawMat(matPlain, { width, height, cx, cy, boxes: statBoxes }, dpr);
      // El cuero (y los demás materiales) son fotos apiladas del mismo tamaño.
      leatherCanvas.style.width = `${Math.round(leather.w)}px`;
      leatherCanvas.style.height = `${Math.round(leather.w / LEATHER_ASPECT)}px`;
      leatherCanvas.style.left = `${cx}px`;
      leatherCanvas.style.top = `${cy}px`;
    };
    // El nombre del material cambia de ancho: se recentra y se recalcula su caja en el mat.
    repaintClosing.current = () => paintClosing();
    const loadClosing = () => {
      if (photo.src) return;
      photo.onload = () => {
        photoReady = true;
        paintClosing();
      };
      photo.src = LEATHER_SRC;
    };

    const setStep = (p: number) => {
      const step = STEP_RANGES.find((s) => p >= s.from && p < s.to) ?? STEP_RANGES[STEP_RANGES.length - 1];
      const local = clamp01((p - step.from) / (step.to - step.from));
      const cardOn = p >= (step.card ?? step.from);
      if (step.id !== activeStep) {
        activeStep = step.id;
        stage.dataset.step = step.id;
        if (guidesOn) drawGuides();
      }
      if (`${step.id}:${cardOn}` !== activeCard) {
        activeCard = `${step.id}:${cardOn}`;
        stage.dataset.card = cardOn ? 'on' : 'off';
        for (const el of steps) el.dataset.active = String(cardOn && el.dataset.step === step.id);
      }
      // Los datos de cada etapa van apareciendo de a uno.
      const current = steps.find((el) => el.dataset.step === step.id);
      const chips = current ? Array.from(current.querySelectorAll<HTMLElement>('[data-chip]')) : [];
      chips.forEach((chip, i) => {
        chip.dataset.on = String(reduced || local > (i + 0.6) / (chips.length + 1));
      });
      // Título de la etapa (arriba a la izquierda) con su avance.
      // En la entrada ya se ve el contador (01 / 04, sin avance): reemplaza al dato del boceto.
      const railIndex = p < RAIL[0].from ? 0 : RAIL.findIndex((r) => p >= r.from && p < r.to);
      const showTitle = railIndex >= 0;
      stepTitle.dataset.on = String(showTitle);
      if (railIndex >= 0) {
        const r = RAIL[railIndex];
        if (stepNum.textContent !== r.number) stepNum.textContent = r.number;
        if (stepName.textContent !== r.label) stepName.textContent = r.label;
      }
      stepSegs.forEach((seg, i) => {
        const r = RAIL[i];
        seg.style.setProperty('--fill', String(clamp01((p - r.from) / (r.to - r.from))));
      });
    };

    const draw = (pRaw: number, dt: number) => {
      const p = reduced ? snapProgress(pRaw) : pRaw;
      const { cam, paper } = cameraFor(p, width, height);
      const m = `matrix(${cam.a} 0 0 ${cam.a} ${cam.e} ${cam.f})`;
      const toScreen = (x: number, y: number) => [cam.a * x + cam.e, cam.a * y + cam.f];

      // 1. Papel y escaneo.
      const scan = smooth(T.vector, T.scanEnd, p);
      paperG.setAttribute('transform', m);
      paperG.style.display = scan >= 1 ? 'none' : '';
      scanClip.setAttribute('height', String(scan * height));
      scanLine.setAttribute('transform', `translate(0 ${scan * height})`);
      scanLine.style.opacity = String(scan > 0 && scan < 1 ? 1 : 0);
      digitalG.style.display = scan <= 0 ? 'none' : '';
      // La mesa digital se va cuando el azul del plano ya la tapa.
      digitalG.style.opacity = String(1 - smooth(T.blueprint + 0.03, T.blueprint + 0.05, p));
      templateG.setAttribute('transform', m);
      templateG.style.opacity = String(0.6 * (1 - smooth(T.traceEnd, T.fillEnd + 0.02, p)));

      // 2. Vector: contorno, nodos, relleno, medidas.
      const trace = clamp01((p - T.traceStart) / (T.traceEnd - T.traceStart));
      const vectorFade = 1 - smooth(T.blueprint, T.blueprint + 0.03, p);
      vectorG.setAttribute(
        'transform',
        `${m} translate(${LOGO_TO_ART.tx} ${LOGO_TO_ART.ty}) scale(${LOGO_TO_ART.scale})`
      );
      vectorG.style.opacity = String(vectorFade);
      vectorG.style.display = trace <= 0 || vectorFade <= 0 ? 'none' : '';
      outline.style.strokeDashoffset = String(totalLen * (1 - trace));
      outline.style.strokeWidth = String(2 / (cam.a * LOGO_TO_ART.scale));
      fill.style.opacity = String(0.55 * smooth(T.traceEnd, T.fillEnd, p));

      const nodeFade = 1 - smooth(T.fillEnd, T.blueprint, p);
      let nodesShown = 0;
      nodes.forEach((node, i) => {
        const on = node.frac <= trace + 0.002 && trace > 0;
        if (on) nodesShown += 1;
        const [x, y] = toScreen(
          node.x * LOGO_TO_ART.scale + LOGO_TO_ART.tx,
          node.y * LOGO_TO_ART.scale + LOGO_TO_ART.ty
        );
        const el = nodeEls[i];
        el.setAttribute('x', (x - 3.5).toFixed(1));
        el.setAttribute('y', (y - 3.5).toFixed(1));
        el.style.opacity = String(on ? nodeFade : 0);
      });

      const bboxOn = smooth(T.traceEnd, T.fillEnd, p) * (1 - smooth(T.blueprint - 0.005, T.blueprint + 0.02, p));
      bbox.style.opacity = String(bboxOn);
      if (bboxOn > 0) {
        const [bx, by] = toScreen(LOGO_BOX.x, LOGO_BOX.y);
        const bw = LOGO_BOX.w * cam.a;
        const bh = LOGO_BOX.h * cam.a;
        bboxRect.setAttribute('x', bx.toFixed(1));
        bboxRect.setAttribute('y', by.toFixed(1));
        bboxRect.setAttribute('width', bw.toFixed(1));
        bboxRect.setAttribute('height', bh.toFixed(1));
        dimW.setAttribute('x', (bx + bw / 2).toFixed(1));
        dimW.setAttribute('y', (by - 12).toFixed(1));
        dimH.setAttribute('transform', `translate(${(bx + bw + 16).toFixed(1)} ${(by + bh / 2).toFixed(1)}) rotate(90)`);
      }

      const crossOn = smooth(T.traceStart - 0.01, T.traceStart + 0.01, p) * (1 - smooth(T.traceEnd - 0.01, T.traceEnd + 0.02, p));
      cross.style.opacity = String(crossOn);
      let tipX = 0;
      let tipY = 0;
      if (crossOn > 0) {
        const pt = outline.getPointAtLength(totalLen * trace);
        [tipX, tipY] = toScreen(
          pt.x * LOGO_TO_ART.scale + LOGO_TO_ART.tx,
          pt.y * LOGO_TO_ART.scale + LOGO_TO_ART.ty
        );
        crossH.setAttribute('y1', tipY.toFixed(1));
        crossH.setAttribute('y2', tipY.toFixed(1));
        crossH.setAttribute('x2', String(width));
        crossV.setAttribute('x1', tipX.toFixed(1));
        crossV.setAttribute('x2', tipX.toFixed(1));
        crossV.setAttribute('y2', String(height));
        crossDot.setAttribute('x', (tipX - 5).toFixed(1));
        crossDot.setAttribute('y', (tipY - 5).toFixed(1));
      }

      // 2b. Plano: fondo azul y el dibujo que se va armando pieza por pieza.
      const bp = clamp01((p - T.blueprint) / (T.bpDone - T.blueprint));
      const bpOut = 1 - smooth(T.machining - 0.02, T.machining + 0.005, p);
      bpBg.style.opacity = String(smooth(T.blueprint, T.blueprint + 0.03, p) * bpOut);
      bpGroup.style.display = bp > 0 && p < T.vectorOut + 0.01 ? '' : 'none';
      if (bp > 0) {
        // El contorno del logo se queda mientras crece el bronce; el resto se va con el azul.
        const logoOut = 1 - smooth(T.blockEnd, T.vectorOut, p);
        const n = bpParts.length || 1;
        bpParts.forEach((el, i) => {
          const t = clamp01((bp - (i / n) * 0.72) / 0.28);
          const out = el.dataset.logo ? logoOut : bpOut;
          if (el.tagName === 'path' && !el.dataset.fade && !el.dataset.fill) {
            el.style.strokeDasharray = '1';
            el.style.strokeDashoffset = String(1 - t);
            el.style.opacity = String(out);
          } else {
            el.style.opacity = String(t * out);
          }
        });
      }

      // 3. Mecanizado.
      // Primero se va el vector; después el bloque crece desde chico hasta el tamaño del sello.
      const mach = smooth(T.machining - 0.02, T.blockStart + 0.005, p);
      // El 3D aparece encima, con el sello en el mismo lugar que el bloque; recién ahí se va el 2D.
      const stamp3d = smooth(T.stamp, T.stamp + 0.025, p);
      canvas.style.opacity = String(mach * (1 - smooth(T.stamp + 0.02, T.stamp + 0.035, p)));
      const st = stampStage.current;
      st.q = clamp01((p - T.stamp) / (T.stampEnd - T.stamp));
      st.x = cam.a * (BLOCK.x + BLOCK.w / 2) + cam.e;
      st.y = cam.a * (BLOCK.y + BLOCK.h / 2) + cam.f;
      st.width = cam.a * BLOCK.w;
      const active3d = p > T.cutEnd - 0.03 && p < T.stampEnd + 0.01;
      if (active3d !== st.active) {
        st.active = active3d;
        st.onActiveChange?.(active3d);
      }
      // Se gira con el mouse mientras está quieto en el centro (antes de darse vuelta).
      st.draggable = st.q > STAMP_Q.drag[0] && st.q < STAMP_Q.drag[1];
      st.still = reduced;
      const wrap3d = stamp3dRef.current;
      if (wrap3d) {
        wrap3d.style.opacity = String(stamp3d);
        wrap3d.style.pointerEvents = st.draggable ? 'auto' : 'none';
      }
      // Señal de arrastre: una platina de giro (elipse con graduación) que abraza la base del sello.
      // Se va cuando ya lo arrastraron una vez.
      dragHint.dataset.on = String(st.draggable && !st.dragged);
      {
        const rx = (st.width / 2) * 1.22; // px del semieje horizontal (100 unidades del SVG)
        const u = rx / 100;
        const baseY = st.y + (st.width * BLOCK.h) / BLOCK.w / 2;
        const ey = baseY - 22 * u * 0.35; // centro de la elipse: la base del sello queda adentro
        Object.assign(dragHint.style, {
          left: `${st.x - 120 * u}px`,
          top: `${ey - 10 * u}px`,
          width: `${240 * u}px`,
          height: `${62 * u}px`,
        });
      }
      if (p > T.vector) {
        setShow3D(true);
        loadClosing();
      }

      // Cierre: cuando el sello se va, el mat se dibuja desde el centro y queda el cuero marcado.
      if (closingDirty && photoReady) paintClosing();
      // El mat aparece fundiéndose sobre el negro con el sello todavía en su lugar: llega al 100 %
      // justo cuando el sello empieza a irse.
      const reveal = smooth(STAMP_Q.mat[0], STAMP_Q.mat[1], st.q);
      matLayer.style.visibility = reveal > 0 ? 'visible' : 'hidden';
      matLayer.style.opacity = reveal.toFixed(3);
      // Con el mat a la vista, las cajas se ven impresas en él (las pinta el canvas, debajo de la luz).
      const matOn = reveal > 0.5 ? 'on' : 'off';
      if (stage.dataset.mat !== matOn) stage.dataset.mat = matOn;
      // El cuero aparece con el mat (abajo del sello dado vuelta) y se asienta con la presión.
      const pressed = smooth(STAMP_Q.press[0], STAMP_Q.press[1], st.q);
      // Presión: el logo del sello (38 de 40 mm del bloque) tiene que medir lo mismo que la marca.
      const leatherW = parseFloat(leatherCanvas.style.width) || 0;
      if (leatherW > 0 && st.width > 0) {
        const leatherH = leatherW / LEATHER_ASPECT;
        st.pressScale = (LEATHER_LOGO.w * leatherW) / (st.width * (LOGO_BOX.w / BLOCK.w));
        st.pressX = (LEATHER_LOGO.cx - 0.5) * leatherW;
        st.pressY = (LEATHER_LOGO.cy - 0.5) * leatherH;
      }

      // 5. Salida: el cuero sube y se desvanece; las cajas se van; el mat se recorta a una tira.
      const exit = smooth(T.outro, T.outro + 0.025, p);
      leatherCanvas.style.opacity = String(reveal * (1 - exit));
      // Cierre: se va la tarjeta del sello y entra la tira de materiales (el del centro se ve entero,
      // los demás quedan rectos y oscuros a los costados), con el nombre arriba, la nota abajo y
      // textos en las esquinas. En la tira los materiales miden un 20 % menos que el cuero de la
      // presión (6,4 módulos de alto): deja aire arriba para el nombre y abajo para el título.
      const closingIn = smooth(T.final - 0.004, T.final + 0.01, p);
      const stripScale = 1 - (1 - (width < 1024 ? mobileStripScale : 0.8)) * closingIn;
      leatherCanvas.style.transform = `translate(-50%, calc(-50% + ${(mobileDy * closingIn - exit * 48).toFixed(1)}px)) scale(${((1.012 - 0.012 * pressed - 0.05 * exit) * stripScale).toFixed(4)})`;
      closing.style.opacity = String(closingIn * (1 - exit));
      const choosing = closingIn > 0.5 && exit < 0.5;
      closing.dataset.on = String(choosing);
      leatherCanvas.dataset.deck = choosing ? 'on' : 'off';
      matFinal.style.opacity = closingIn.toFixed(3);
      if (p < T.final - 0.01 && materialRef.current !== 0) {
        materialRef.current = 0;
        setMaterial(0);
      }
      matPlain.style.opacity = exit.toFixed(3);
      const strip = smooth(T.strip, T.strip + 0.04, p);
      const stripH = stripHeight();
      const stripCut = ((height - stripH) / 2) * strip;
      matLayer.style.clipPath = strip > 0 ? `inset(${stripCut.toFixed(1)}px 0)` : '';
      stripBg.style.opacity = strip > 0 ? '1' : '0';
      stripEdges.style.opacity = String(smooth(T.strip + 0.025, T.strip + 0.04, p));
      stripEdges.style.top = `${((height - stripH) / 2).toFixed(1)}px`;
      stripEdges.style.height = `${stripH}px`;
      // Indicadores: entran de a uno y cuentan hasta su valor.
      const sp = clamp01((p - T.stats) / 0.035);
      statCells.forEach((cell, i) => {
        const t = clamp01((sp - i * 0.14) / 0.5);
        cell.style.opacity = t.toFixed(3);
        cell.style.transform = `translateY(${((1 - t) * 18).toFixed(1)}px)`;
        const valueEl = cell.querySelector<HTMLElement>('[data-stat-value]');
        const target = valueEl?.dataset.statValue ?? '';
        const m = target.match(/^(\+?)(\d+)(.*)$/);
        if (valueEl && m) {
          const eased = 1 - Math.pow(1 - t, 3);
          const n = Math.round(Number(m[2]) * (0.8 + 0.2 * eased));
          const txt = t >= 1 ? target : `${m[1]}${n}${m[3]}`;
          if (valueEl.textContent !== txt) valueEl.textContent = txt;
        }
      });
      const cut = clamp01((p - T.cutStart) / (T.cutEnd - T.cutStart));
      if (mach > 0) {
        renderer.render({
          cam,
          grow: smooth(T.blockStart, T.blockEnd, p),
          cut,
          glint: clamp01((p - (T.cutEnd + 0.002)) / 0.018),
          dt,
          still: reduced,
        });
      }

      // Panel de datos técnicos.
      let hudText = '';
      if (trace > 0 && p < T.blueprint) {
        const x = ((tipX - cam.e) / cam.a - LOGO_BOX.x) * MM_PER_ART;
        const y = ((tipY - cam.f) / cam.a - LOGO_BOX.y) * MM_PER_ART;
        hudText =
          trace < 1
            ? `Trazando · ${nodesShown}/${nodes.length} nodos · X ${x.toFixed(1)} Y ${y.toFixed(1)} mm`
            : `Vector listo · ${nodes.length} nodos · ${(LOGO_BOX.w * MM_PER_ART).toFixed(0)} × ${(LOGO_BOX.h * MM_PER_ART).toFixed(1)} mm`;
      } else if (p >= T.vectorOut && cut < 1) {
        const info = renderer.passInfo(cut);
        hudText =
          cut <= 0
            ? `Bloque de bronce · ${info.passes} pasadas siguiendo el contorno`
            : info.tool === 'roughing'
              ? `Desbaste · fresa recta 6 mm · pasada ${info.pass}/${info.roughing} · ${Math.round(cut * 100)}%`
              : `Terminación · fresa fina 0,6 mm · ${Math.round(cut * 100)}%`;
      } else if (cut >= 1 && p < T.stamp) {
        hudText = 'Mecanizado completo · 100%';
      }
      if (hud.textContent !== hudText) hud.textContent = hudText;
      hud.style.opacity = hudText ? '1' : '0';

      stage.dataset.paper = paper > 0.5 ? 'true' : 'false';
    };

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      target = readProgress();
      const next = shown < 0 || reduced ? target : shown + (target - shown) * Math.min(1, dt * 7);
      shown = Math.abs(next - target) < 0.0004 ? target : next;
      setStep(target);
      draw(shown, dt);
      // Sigue solo mientras la animación alcanza al scroll o hay viruta en el aire; con el scroll
      // quieto el bucle se apaga (no gasta batería ni CPU) y lo vuelve a prender el próximo scroll.
      raf = visible && (shown !== target || renderer.animating) ? requestAnimationFrame(frame) : 0;
    };

    /** Prende el bucle (si la sección está a la vista y no está ya corriendo). */
    const wake = () => {
      if (!visible || raf) return;
      lastTime = performance.now();
      raf = requestAnimationFrame(frame);
    };
    const stop = () => {
      visible = false;
      cancelAnimationFrame(raf);
      raf = 0;
      // Fuera de pantalla el 3D tampoco dibuja (al volver, el próximo cuadro lo prende si toca).
      const st = stampStage.current;
      if (st.active) {
        st.active = false;
        st.onActiveChange?.(false);
      }
    };
    window.addEventListener('scroll', wake, { passive: true });

    const ro = new ResizeObserver(() => {
      resize();
      // Si hay un cuadro pendiente, ese ya repinta (resize fuerza el repintado).
      if (!raf) frame(performance.now());
    });
    ro.observe(stage);
    // Lo de arriba de la pista cambia de alto (imágenes, fuentes, secciones que se reordenan):
    // se vuelve a medir dónde empieza. Solo lee el layout, no escribe nada.
    const layoutRo = new ResizeObserver(() => {
      measure();
      wake();
    });
    layoutRo.observe(track.closest('[data-home-scroll]') ?? document.body);
    resize();
    frame(performance.now());
    // Las cajas de texto se miden con la fuente final: si carga después, se vuelve a armar.
    document.fonts?.ready.then(() => {
      if (disposed) return;
      resize();
      if (!raf) frame(performance.now());
    });

    // Recorridos de fresa y texturas del bronce: se calculan en un momento libre, apenas
    // la sección se acerca, para no trabar ni la carga de la página ni el scroll.
    let prepared = false;
    const prepare = () => {
      if (prepared) return;
      prepared = true;
      // Cada trabajo pesado espera un momento con el scroll quieto, de a uno.
      const later = (cb: () => void) => {
        cancelQuiet = whenScrollQuiet(() => {
          if (!disposed) cb();
        });
      };
      later(() => {
        renderer.prepare();
        shown = -1; // repinta con los recorridos ya calculados
        wake();
        later(() => {
          // Plantilla del vector: ya filtrada, sin filtro SVG por cuadro.
          bakeTemplate(SKETCH.src).then((url) => {
            if (!url || disposed) {
              if (url) URL.revokeObjectURL(url);
              return;
            }
            templateUrl = url;
            const img = templateG.querySelector('image');
            img?.setAttribute('href', url);
            img?.removeAttribute('filter');
            // El sello 3D se monta (y se calienta) acá, con la entrada todavía quieta, y no en
            // medio de la animación del vector: armar la escena traba un momento.
            later(() => setShow3D(true));
          });
        });
      });
    };
    let cancelQuiet = () => {};
    let disposed = false;
    let templateUrl = '';

    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          prepare();
          visible = true;
          measure();
          wake();
        } else stop();
      },
      { rootMargin: '100px 0px' }
    );
    io.observe(track);

    return () => {
      disposed = true;
      cancelQuiet();
      if (templateUrl) URL.revokeObjectURL(templateUrl);
      stop();
      window.removeEventListener('scroll', wake);
      ro.disconnect();
      layoutRo.disconnect();
      io.disconnect();
      nodeEls.forEach((el) => el.remove());
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  return (
    <section
      id="oficio-identidad"
      // El escenario fijo cuelga debajo de la barra: acá la barra no se esconde (ver Header).
      data-keep-header
      aria-labelledby="proceso-titulo"
      className="relative z-[1] bg-[var(--alcohn-ink)] max-md:order-4"
    >
      <div ref={trackRef} className="relative h-[1200vh]">
        <div
          ref={stageRef}
          data-step="intro"
          className="group/stage sticky top-14 h-[calc(100svh-3.5rem)] w-full overflow-hidden lg:top-16 lg:h-[calc(100svh-4rem)]"
        >
          {/* Escenas 1 y 2: papel → digital → vector */}
          <svg ref={svgRef} className="absolute inset-0 h-full w-full" aria-hidden="true">
            <defs>
              <pattern id="proc-grid-minor" width="24" height="24" patternUnits="userSpaceOnUse">
                <path d="M24 0H0V24" fill="none" stroke="rgba(255,255,255,0.045)" strokeWidth="1" />
              </pattern>
              <pattern id="proc-grid-major" width="120" height="120" patternUnits="userSpaceOnUse">
                <path d="M120 0H0V120" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
              </pattern>
              <linearGradient id="proc-scan-glow" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#e7b57a" stopOpacity="0" />
                <stop offset="1" stopColor="#e7b57a" stopOpacity="0.28" />
              </linearGradient>
              {/* Deja solo el grafito del dibujo, en claro: plantilla para calcar. */}
              <filter id="proc-template" x="0" y="0" width="1" height="1" colorInterpolationFilters="sRGB">
                <feColorMatrix
                  type="matrix"
                  values="0 0 0 0 0.86  0 0 0 0 0.84  0 0 0 0 0.8  -0.6378 -2.1456 -0.2166 0 1.75"
                />
              </filter>
              <clipPath id="proc-scan-clip">
                <rect data-scan-clip x="0" y="0" width="0" height="0" />
              </clipPath>
            </defs>

            <g data-paper>
              <image href={SKETCH.src} width={SKETCH.width} height={SKETCH.height} preserveAspectRatio="none" />
            </g>

            <g data-digital clipPath="url(#proc-scan-clip)" style={{ display: 'none' }}>
              <rect width="100%" height="100%" fill="#121417" />
              <rect width="100%" height="100%" fill="url(#proc-grid-minor)" />
              <rect width="100%" height="100%" fill="url(#proc-grid-major)" />
              <g data-template>
                <image
                  href={SKETCH.src}
                  width={SKETCH.width}
                  height={SKETCH.height}
                  preserveAspectRatio="none"
                  filter="url(#proc-template)"
                />
              </g>
            </g>

            <g data-scan-line style={{ opacity: 0 }}>
              <rect x="0" y="-70" width="100%" height="70" fill="url(#proc-scan-glow)" />
              <rect x="0" y="-1" width="100%" height="2" fill="#f2c590" />
            </g>

          </svg>

          {/* Escena 3: mesa de la fresadora + bloque */}
          <canvas ref={canvasRef} className="process-bed absolute inset-0 h-full w-full" style={{ opacity: 0 }} aria-hidden="true" />

          {/* Plano (blueprint): fondo azul con grilla y papel */}
          <div data-bp-bg className="process-blueprint absolute inset-0" style={{ opacity: 0 }} aria-hidden="true" />

          {/* El vector y el plano van encima del bronce: el contorno se queda mientras el bloque crece debajo. */}
          <svg ref={overlayRef} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
            <g data-vector style={{ display: 'none' }}>
              <path data-fill d={ALCOHN_LOGO_PATH} fill="#c48d52" fillRule="evenodd" style={{ opacity: 0 }} />
              <path
                data-outline
                d={ALCOHN_LOGO_PATH}
                fill="none"
                stroke="#f0c48e"
                strokeLinejoin="round"
              />
            </g>

            <g data-nodes />

            <g data-bbox style={{ opacity: 0 }} className="font-mono text-[13px] font-semibold">
              <rect data-bbox-rect fill="none" stroke="rgba(240,196,142,0.85)" strokeDasharray="5 4" />
              <text data-dim-w textAnchor="middle" fill="#f0c48e">
                {`${(LOGO_BOX.w * MM_PER_ART).toFixed(0)} mm`}
              </text>
              <text data-dim-h textAnchor="middle" fill="#f0c48e">
                {`${(LOGO_BOX.h * MM_PER_ART).toFixed(1).replace('.', ',')} mm`}
              </text>
            </g>

            <g data-cross style={{ opacity: 0 }}>
              <line data-cross-h x1="0" stroke="rgba(240,196,142,0.28)" strokeWidth="1" />
              <line data-cross-v y1="0" stroke="rgba(240,196,142,0.28)" strokeWidth="1" />
              <rect data-cross-dot width="10" height="10" fill="none" stroke="#fff" strokeWidth="1.5" />
            </g>

            <defs>
              <pattern id="bp-hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <line x1="0" y1="0" x2="0" y2="7" stroke="rgba(236,242,255,0.38)" strokeWidth="1" />
              </pattern>
            </defs>
            <g data-blueprint className="font-mono" style={{ display: 'none' }} />
          </svg>

          {/* Cierre: mat de diseño y cuero marcado (debajo del 3D, que es transparente) */}
          {/* Fondo claro de la web: queda arriba y abajo de la tira cuando el mat se recorta. */}
          <div data-strip-bg className="atelier-page absolute inset-0" style={{ opacity: 0 }} aria-hidden="true" />

          <div
            data-mat-layer
            className="pointer-events-none absolute inset-0"
            // Fondo del mat por si su lienzo no llega a dibujarse: la tira de indicadores (texto
            // blanco) nunca queda sobre el fondo claro de la página.
            style={{ visibility: 'hidden', background: '#0d0f0e' }}
            aria-hidden="true"
          >
            <canvas data-mat className="absolute inset-0 h-full w-full" />
            <canvas data-mat-final className="absolute inset-0 h-full w-full" style={{ opacity: 0 }} />
            <canvas data-mat-plain className="absolute inset-0 h-full w-full" style={{ opacity: 0 }} />
            <div
              data-leather
              data-deck="off"
              className="process-leather absolute"
              style={{ opacity: 0, transform: 'translate(-50%, -50%)' }}
              onTouchStart={(e) => {
                const p = e.touches[0];
                swipeStart.current = { x: p.clientX, y: p.clientY };
              }}
              onTouchEnd={(e) => {
                const s = swipeStart.current;
                swipeStart.current = null;
                if (!s) return;
                const p = e.changedTouches[0];
                const dx = p.clientX - s.x;
                const dy = p.clientY - s.y;
                if (Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(dy) * 1.3) {
                  swipedAt.current = Date.now();
                  stepMaterial(dx < 0 ? 1 : -1);
                }
              }}
              onWheel={(e) => {
                if (Math.abs(e.deltaX) < 24 || Math.abs(e.deltaX) < Math.abs(e.deltaY)) return;
                if (Date.now() - wheelAt.current < 450) return;
                wheelAt.current = Date.now();
                stepMaterial(e.deltaX > 0 ? 1 : -1);
              }}
            >
              {PROCESS_MATERIALS.map((m, i) => {
                // Lugar en la tira: 0 al centro, ±1 y ±2 a los costados (la tira es circular).
                let k = (i - material + N_MAT) % N_MAT;
                if (k > N_MAT / 2) k -= N_MAT;
                const slot = Math.abs(k) <= 2 ? String(k) : 'out';
                const shift = stripShift(material, k);
                // Todos son enlaces a la ficha del material (el mismo elemento siempre, así la tira
                // anima al girar). El del centro lleva a comprar; los de los costados giran la tira.
                return (
                  <a
                    key={m.id}
                    href={marketPath(market, `/sellos/${m.buy.slug}`)}
                    data-slot={slot}
                    style={{ '--tx': `${shift.tx}%`, '--txh': `${shift.txh}%` } as React.CSSProperties}
                    tabIndex={-1}
                    draggable={false}
                    className="process-leather__img"
                    onClick={(e) => {
                      if (Date.now() - swipedAt.current < 500) {
                        e.preventDefault();
                        return;
                      }
                      if (k === 0) return;
                      e.preventDefault();
                      setMaterial(i);
                    }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={m.src}
                      alt={i === material ? `Logo de Alcohn marcado en ${m.name.toLowerCase()}, ${m.technique.toLowerCase()}` : ''}
                      draggable={false}
                      loading={i === 0 ? 'eager' : 'lazy'}
                    />
                    {k === 0 ? (
                      <span className="process-leather__buy">
                        Comprar para {m.buy.label}
                        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="m6 3 5 5-5 5" /></svg>
                      </span>
                    ) : (
                      <span className="process-leather__name">{m.name}</span>
                    )}
                  </a>
                );
              })}
            </div>
          </div>

          {/* Etapa 04: el sello 3D sobre el mat (se monta cuando la sección se acerca) */}
          <div
            ref={stamp3dRef}
            className="absolute inset-0"
            style={{ opacity: 0, pointerEvents: 'none' }}
            aria-hidden="true"
          >
            {show3D && <ProcessStamp3D stage={stampStage} className="h-full w-full" />}
          </div>

          {/* Señal de que el sello 3D se puede girar (solo mientras se puede arrastrar). */}
          <div data-drag-hint className="process-gizmo max-lg:hidden" aria-hidden="true">
            <svg viewBox="-120 -10 240 62" className="h-full w-full overflow-visible">
              {/* Graduación cada 10° sobre la mitad de adelante de la platina. */}
              {Array.from({ length: 19 }, (_, n) => {
                const a = (n * 10 * Math.PI) / 180;
                const x = Math.cos(a) * 100;
                const y = Math.sin(a) * 22;
                const len = n % 9 === 0 ? 5 : n % 3 === 0 ? 3.4 : 2;
                return <line key={n} x1={x} y1={y} x2={x * (1 + len / 100)} y2={y + len * 0.9} className="process-gizmo__tick" />;
              })}
              <path d="M-100 0A100 22 0 0 0 100 0" className="process-gizmo__arc" />
              <path d="M-100 0A100 22 0 0 1 100 0" className="process-gizmo__arc process-gizmo__arc--back" />
              <path d="M95 -4.5L100 0L104.5 -5.5M-95 -4.5L-100 0L-104.5 -5.5" className="process-gizmo__arrow" />
              <circle r="2.2" className="process-gizmo__dot">
                <animateMotion dur="3.2s" repeatCount="indefinite" keyPoints="0;1;0" keyTimes="0;0.5;1" calcMode="spline" keySplines="0.45 0 0.55 1;0.45 0 0.55 1" path="M-100 0A100 22 0 0 0 100 0" />
              </circle>
              <text x="0" y="40" textAnchor="middle" className="process-gizmo__label">
                Arrastrá · 360°
              </text>
            </svg>
          </div>

          {/* 04 (desktop): en lugar de una tarjeta, cuatro contrastes de bronce (como los que se
              estampan en las piezas) con lo que tiene cada sello. Van en la columna izquierda. */}
          <ul data-warranty className="process-seal max-lg:hidden" aria-label="Qué tiene tu sello">
            {SEALS.map((s, i) => (
              <li key={s.title} className="process-seal__item" style={{ transitionDelay: `${i * 0.12}s` }}>
                <SealMark ring={s.ring} ringId="process-seal-ring" withDefs={i === 0} />
                <div>
                  <p className="process-seal__title">{s.title}</p>
                  <p className="process-seal__copy">{s.copy}</p>
                </div>
              </li>
            ))}
          </ul>

          {/* Entrada (desktop): composición en diagonal sobre la hoja. Título abajo a la izquierda,
              texto arriba a la derecha y dos detalles en las otras esquinas. */}
          <div data-step="intro" data-active="true" className="process-intro max-lg:hidden">
            <div data-intro-title className="process-intro__title">
              <p className="process-intro__eyebrow">Lo que hacemos en Alcohn</p>
              <h2 id="proceso-titulo" className="process-intro__h">
                Materializamos tu marca <span className="process-intro__accent">en bronce.</span>
              </h2>
            </div>
            <p data-intro-copy className="process-intro__copy">
              De tu logo a una pieza de bronce macizo en relieve: lo dibujamos, lo medimos y lo mecanizamos en
              CNC. Así lo hacemos.
            </p>
            <p data-intro-corner="br" className="process-intro__corner scroll-cue-pill">
              <span className="scroll-cue-pill__mouse" aria-hidden="true" />
              Scrolleá para ver el proceso
              <span className="scroll-cue-pill__chevrons" aria-hidden="true">
                <span />
                <span />
              </span>
            </p>
          </div>

          {/* Cierre (desktop): nombre del material, nota y textos de esquina, sobre la tira. */}
          <div data-closing data-on="false" className="process-closing" style={{ opacity: 0 }}>
            <div data-cl-title className="process-closing__title">
              <div className="process-closing__row">
                <button
                  type="button"
                  aria-label="Material anterior"
                  onClick={() => setMaterial((material - 1 + N_MAT) % N_MAT)}
                  className="process-closing__arrow"
                >
                  <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3 5 8l5 5" /></svg>
                </button>
                <h3 className="process-closing__name" aria-live="polite">
                  {activeMaterial.name}
                </h3>
                <button
                  type="button"
                  aria-label="Material siguiente"
                  onClick={() => setMaterial((material + 1) % N_MAT)}
                  className="process-closing__arrow"
                >
                  <svg viewBox="0 0 16 16" aria-hidden="true"><path d="m6 3 5 5-5 5" /></svg>
                </button>
              </div>
              <p className="process-closing__tech">{activeMaterial.technique}</p>
              <a href={marketPath(market, `/sellos/${activeMaterial.buy.slug}`)} className="process-closing__sr-buy">
                Comprar sello para {activeMaterial.buy.label}
              </a>
            </div>
            {/* Celular: el botón de compra va debajo del material (no encima de la foto). */}
            <a
              data-cl-buy
              href={marketPath(market, `/sellos/${activeMaterial.buy.slug}`)}
              className="process-closing__buy lg:hidden"
            >
              Comprar para {activeMaterial.buy.label}
              <svg viewBox="0 0 16 16" aria-hidden="true"><path d="m6 3 5 5-5 5" /></svg>
            </a>
            <p data-cl-note className="process-closing__note">
              {activeMaterial.note}
            </p>
            <p data-cl-corner="tl" className="process-closing__corner">
              Alcohn · Taller CNC
              <br />
              Un sello · {N_MAT} materiales
            </p>
            <p data-cl-corner="tr" className="process-closing__corner text-right">
              Bronce macizo · relieve 3 mm
              <br />
              Flanco 15° · rosca M6
            </p>
            <p data-cl-corner="br" className="process-closing__corner text-right">
              Hecho en Argentina
              <br />
              Listo en 72 hs hábiles
            </p>
          </div>

          {/* Final: tira con los indicadores (usa el mat recortado de fondo) */}
          <div
            data-strip-edges
            className="pointer-events-none absolute inset-x-0 border-y border-white/20"
            style={{ opacity: 0 }}
            aria-hidden="true"
          />
          <div
            data-strip
            className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 px-[18px] md:px-[34px]"
            aria-label="Indicadores de confianza"
          >
            {/* Los 4 indicadores ocupan todo el ancho, de marco a marco del mat. */}
            <div data-strip-inner className="trust-stats-strip__inner w-full">
              {stats.map((stat) => (
                <div key={stat.label} data-stat-cell className="trust-stats-strip__cell process-stat" style={{ opacity: 0 }}>
                  <p data-stat-value={stat.value} className="trust-stats-strip__value tabular-nums">
                    {stat.value}
                  </p>
                  <p className="trust-stats-strip__label">
                    <span className="sm:hidden">{stat.mobileLabel}</span>
                    <span className="hidden sm:inline">{stat.label}</span>
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Guías de la retícula (solo para revisar: ?grid o tecla G) */}
          <div data-grid-guides className="pointer-events-none absolute inset-0 z-[60]" style={{ display: 'none' }} aria-hidden="true" />

          {/* Datos técnicos */}
          <p
            data-hud
            aria-hidden="true"
            className="pointer-events-none absolute left-4 right-4 top-[58px] text-left font-mono text-[10px] uppercase leading-[18px] tracking-[0.14em] text-[#f0c48e] opacity-0 transition-opacity duration-300 md:text-[11px] lg:left-auto lg:top-4 lg:max-w-[70%] lg:text-right"
          />

          {/* Título de la etapa, arriba a la izquierda: toma el color del fondo de cada etapa */}
          <div data-step-title data-on="false" className="process-steptitle pointer-events-none absolute left-4 top-4" aria-hidden="true">
            <p className="font-mono text-[11px] uppercase tracking-[0.16em]">
              <span data-st-num>01</span>
              <span className="opacity-55"> / 04 · </span>
              <span data-st-name>Tu logo</span>
            </p>
            <div className="mt-2 flex gap-1">
              {RAIL.map((r) => (
                <span key={r.id} data-st-seg className="process-steptitle__seg" />
              ))}
            </div>
          </div>

          {/* Textos de cada etapa */}
          <div
            data-text-box
            className="pointer-events-none absolute inset-x-4 bottom-4 lg:inset-x-auto lg:bottom-auto lg:left-5 lg:top-1/2 lg:w-[400px] lg:-translate-y-1/2 xl:left-10"
          >
            <div className="relative grid h-full grid-cols-1 grid-rows-1">
              {/* Celular: tarjeta abajo. En desktop la entrada es la composición de .process-intro. */}
              <StepCard id="intro" variant="headline" eyebrow="Lo que hacemos en Alcohn">
                <h2 className="process-title">
                  Materializamos tu marca <span className="process-title__accent">en bronce.</span>
                </h2>
                <p className="process-copy">
                  De tu logo a una pieza de bronce macizo en relieve: lo dibujamos, lo medimos y lo mecanizamos en CNC.
                </p>
                <p className="scroll-cue-pill mt-4">
                  Deslizá para ver el proceso
                  <span className="scroll-cue-pill__chevrons" aria-hidden="true">
                    <span />
                    <span />
                  </span>
                </p>
              </StepCard>

              <StepCard id="logo" side="right" eyebrow="01 · Tu logo" chips={['Archivo, foto o dibujo', 'Lo revisamos con vos']}>
                <h3 className="process-title">Todo empieza con tu idea.</h3>
                <p className="process-copy">
                  Mandanos tu logo como lo tengas: un archivo, una foto o un dibujo a mano en una hoja.
                </p>
              </StepCard>

              <StepCard
                id="vector"
                eyebrow="02 · Vector"
                chips={['Trazado limpio', 'Medida exacta', 'Vista previa antes de pagar']}
              >
                <h3 className="process-title">Lo pasamos a vector.</h3>
                <p className="process-copy">
                  Redibujamos cada línea con precisión para que la máquina pueda seguirla. Antes de pagar, ves cómo queda tu
                  sello.
                </p>
              </StepCard>

              <StepCard
                id="blueprint"
                side="right"
                eyebrow="02 · El plano"
              >
                <h3 className="process-title">Y dibujamos el plano de tu sello.</h3>
                <p className="process-copy">
                  Antes de tocar el bronce definimos cada medida: el bloque, la altura del relieve y el ángulo de sus
                  paredes, para que marque limpio.
                </p>
              </StepCard>

              <StepCard
                id="machining"
                eyebrow="03 · Mecanizado"
                chips={['Bronce macizo', 'Precisión CNC', 'Listo en 72 hs hábiles']}
              >
                <h3 className="process-title">Lo mecanizamos en bronce.</h3>
                <p className="process-copy">
                  Mecanizamos el bronce macizo con fresas de alta precisión: el trazado sale limpio, exactamente como tu diseño.
                </p>
              </StepCard>

              {/* 04 en celular: sin caja, los mismos cuatro sellos que en desktop, en dos columnas. */}
              <StepCard id="stamp">
                <h3 className="sr-only">Listo para dejar tu marca: qué tiene tu sello</h3>
                <ul className="process-seals-m">
                  {SEALS.map((s, i) => (
                    <li key={s.title} className="process-seals-m__item">
                      <SealMark ring={s.ring} ringId="process-seal-ring-m" withDefs={i === 0} />
                      <p className="process-seal__title">{s.title}</p>
                      <p className="process-seal__copy">{s.copy}</p>
                    </li>
                  ))}
                </ul>
              </StepCard>

              <StepCard id="final">
                <h3 className="process-title">Tu marca, lista para dejar huella.</h3>
                <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-2">
                  <Link
                    href={designHref}
                    className="inline-flex min-h-[44px] items-center gap-2 bg-white px-4 text-xs font-semibold uppercase tracking-wider text-neutral-950 transition-colors hover:bg-[var(--alcohn-paper)]"
                  >
                    {designLabel}
                  </Link>
                  <Link
                    href={casesHref}
                    className="inline-flex min-h-[44px] items-center px-0 text-xs font-semibold uppercase tracking-wider text-white/80 underline lg:px-2 decoration-white/40 underline-offset-4 transition-colors hover:text-white hover:decoration-white"
                  >
                    Ver trabajos reales
                  </Link>
                </div>
              </StepCard>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/**
 * Corrimiento de cada material en la tira (en % del ancho del lienzo), para que el espacio que se ve
 * entre uno y otro sea el mismo aunque las fotos ocupen anchos distintos (`fit`).
 * Vecinos al 68 % y al 55 %; al pasar el cursor crecen (74 % / 60 %) y se acercan al centro.
 */
const STRIP = { s1: 0.68, s2: 0.55, s1h: 0.74, s2h: 0.6, gap: 0.07 };
function stripShift(center: number, k: number) {
  if (k === 0 || Math.abs(k) > 2) return { tx: 0, txh: 0 };
  const n = PROCESS_MATERIALS.length;
  const fit = (step: number) => PROCESS_MATERIALS[(center + step + n) % n].fit;
  const sign = Math.sign(k);
  const f0 = fit(0);
  const f1 = fit(sign);
  const off1 = f0 / 2 + STRIP.gap + (f1 * STRIP.s1) / 2;
  if (Math.abs(k) === 1) {
    const off1h = f0 / 2 + STRIP.gap * 0.55 + (f1 * STRIP.s1h) / 2;
    return { tx: sign * off1 * 100, txh: sign * off1h * 100 };
  }
  const f2 = fit(2 * sign);
  const base = off1 + (f1 * STRIP.s1) / 2;
  const off2 = base + STRIP.gap * 0.8 + (f2 * STRIP.s2) / 2;
  const off2h = base + STRIP.gap * 0.45 + (f2 * STRIP.s2h) / 2;
  return { tx: sign * off2 * 100, txh: sign * off2h * 100 };
}

/** Lo que tiene cada sello (04, desktop). Solo datos que la web ya garantiza. */
const SEALS = [
  {
    ring: 'GARANTÍA DE POR VIDA · ALCOHN ·',
    title: 'Garantía de por vida',
    copy: 'Si tu sello tiene un problema, nos hacemos cargo o te ayudamos a resolverlo.',
  },
  {
    ring: 'VISTA PREVIA · ANTES DE PAGAR ·',
    title: 'Lo ves antes de pagar',
    copy: 'Te mostramos cómo queda tu logo en el sello antes de fabricarlo.',
  },
  {
    ring: 'BRONCE MACIZO · CNC · ARGENTINA ·',
    title: 'Bronce macizo, en CNC',
    copy: 'Mecanizado en nuestro taller en Argentina, con relieve de 3 mm.',
  },
  {
    ring: 'LISTO EN 72 HS HÁBILES · ALCOHN ·',
    title: 'Listo en 72 hs hábiles',
    copy: 'Sale del taller con su rosca M6, listo para marcar.',
  },
];

/** Contraste de bronce: anillo con texto que gira y el isologo al centro. */
function SealMark({ ring, ringId, withDefs }: { ring: string; ringId: string; withDefs: boolean }) {
  return (
    <svg viewBox="0 0 120 120" className="process-seal__mark" aria-hidden="true">
      {withDefs && (
        <defs>
          <path id={ringId} d="M60 60m-45 0a45 45 0 1 1 90 0a45 45 0 1 1-90 0" />
        </defs>
      )}
      <circle cx="60" cy="60" r="58" className="process-seal__line" />
      <circle cx="60" cy="60" r="33" className="process-seal__line" />
      <g className="process-seal__ring">
        <text className="process-seal__text">
          <textPath href={`#${ringId}`} textLength="280" lengthAdjust="spacing">
            {ring}
          </textPath>
        </text>
      </g>
      <path d={ALCOHN_LOGO_PATH} fillRule="evenodd" className="process-seal__logo" transform="translate(4.34 22.88) scale(0.4365)" />
    </svg>
  );
}

function StepCard({
  id,
  eyebrow,
  chips,
  side = 'left',
  variant = 'card',
  children,
}: {
  id: StepId;
  eyebrow?: string;
  chips?: string[];
  /** headline: sin caja, título grande en tinta sobre el papel (la entrada, solo desktop). */
  variant?: 'card' | 'headline';
  /** En desktop la tarjeta alterna de lado en cada etapa, para que el cambio se note. */
  side?: 'left' | 'right';
  children: React.ReactNode;
}) {
  return (
    <article
      data-step={id}
      data-active={id === 'intro' ? 'true' : 'false'}
      data-side={side}
      data-variant={variant}
      className="process-card [grid-area:1/1]"
    >
      {eyebrow && <p className="mb-3 font-mono text-[11px] uppercase tracking-[0.16em] text-[#f0c48e]">{eyebrow}</p>}
      {children}
      {chips && (
        <ul className="mt-4 flex flex-wrap gap-1.5">
          {chips.map((chip) => (
            <li key={chip} data-chip data-on="false" className="process-chip">
              {chip}
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}
