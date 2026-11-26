/**
 * Escenas fotográficas para las muestras de materiales nuevos.
 * Las coordenadas están medidas sobre las fotos originales (1536×1024).
 */

export type SceneMaterial =
  | 'pan'
  | 'fruta'
  | 'hielo'
  | 'ceramica'
  | 'lacre'
  | 'madera'
  | 'cuero'
  | 'jabon'
  | 'chocolate'
  /** Chocolate marcado con sello de disco: hueco redondo con el logo en sobrerrelieve. */
  | 'chocolate-relieve'
  | 'cuerina'
  /** Cartón marcado a presión, en frío: bajorrelieve sin color. */
  | 'carton-presion'
  /** Cartón marcado con calor: quemado marrón con hundimiento leve. */
  | 'carton-calor';

export type SurfaceModel =
  /** Plano. `foreshorten` < 1 si la cámara lo ve inclinado (achica el eje vertical). */
  | { kind: 'flat'; foreshorten?: number; converge?: number }
  /**
   * Domo visto desde arriba (tapa de pan). Radio de curvatura en mm.
   * `bow`: cuánto se arquea una línea recta al seguir el domo (cámara no del todo cenital).
   */
  | { kind: 'dome'; radiusMm: number; bow?: number }
  /** Cilindro vertical visto de frente (taza). Radio en mm. */
  | { kind: 'cylinderV'; radiusMm: number };

export type SceneZone =
  | { kind: 'ellipse'; rx: number; ry: number }
  | { kind: 'rect'; hw: number; hh: number };

export interface MockupScene {
  id: string;
  material: SceneMaterial;
  /** Archivo dentro de `public/mockup-scenes/`. */
  file: string;
  /** Centro de la zona donde va el sello (px de la foto). */
  cx: number;
  cy: number;
  /** Píxeles por milímetro en el centro de la zona. */
  pxPerMm: number;
  surface: SurfaceModel;
  /** Zona útil para el logo, en px alrededor del centro. */
  zone: SceneZone;
  /** Dirección hacia la luz en el plano de la imagen (x derecha, y abajo). */
  light: [number, number];
  /** Lado largo por defecto del logo en mm (antes de elegir la medida). */
  defaultLongMm: number;
  /** Cuánto se hunde/aplasta el material (mm): define cuánto marca en zonas curvas. */
  complianceMm: number;
  /** Desenfoque de la foto en la zona (px) y grano (niveles 0-255). */
  photoBlurPx: number;
  photoNoise: number;
  /** Recorte por color (p. ej. solo sobre la piel naranja). */
  colorClip?: 'citrusPeel';
  /** Recorte final de la foto (zoom sobre la marca), en px de la foto original. */
  crop?: { x: number; y: number; w: number; h: number };
  /** Textura real del material ya marcado (pan y piel quemados, madera quemada, cuero prensado). */
  burnTexture?: { file: string; texPxPerMm: number };
  /** Superficie sin límite (madera, cuero): el logo siempre se dibuja a la medida de la escena. */
  ignoreSize?: boolean;
  /** Viñeta suave de cámara (0-1) para texturas planas sin contexto. */
  vignette?: number;
  /** Ajuste de color de toda la foto (multiplica R, G, B). */
  grade?: [number, number, number];
}

export const MOCKUP_SCENES: Record<string, MockupScene> = {
  'madera-natural': {
    id: 'madera-natural',
    material: 'madera',
    file: 'madera-natural.webp',
    cx: 836,
    cy: 470,
    pxPerMm: 17,
    surface: { kind: 'flat' },
    zone: { kind: 'rect', hw: 540, hh: 310 },
    light: [-0.4, -0.92],
    defaultLongMm: 54,
    complianceMm: 100,
    photoBlurPx: 0.45,
    photoNoise: 2,
    burnTexture: { file: 'texturas/madera-quemada.webp', texPxPerMm: 17 },
    ignoreSize: true,
    vignette: 0.16,
    // 3:2 como el resto de las escenas.
    crop: { x: 130, y: 0, w: 1411, h: 941 },
  },
  'cuero-natural': {
    id: 'cuero-natural',
    material: 'cuero',
    file: 'cuero-natural.webp',
    cx: 768,
    cy: 512,
    pxPerMm: 17,
    surface: { kind: 'flat' },
    zone: { kind: 'rect', hw: 540, hh: 340 },
    light: [-0.5, -0.87],
    defaultLongMm: 58,
    complianceMm: 100,
    photoBlurPx: 0.45,
    photoNoise: 2,
    burnTexture: { file: 'texturas/cuero-presionado.webp', texPxPerMm: 17 },
    ignoreSize: true,
    vignette: 0.16,
    // Tono del cuero: más tostado y rojizo.
    grade: [0.88, 0.775, 0.715],
  },
  'pan-hamburguesa-cenital': {
    id: 'pan-hamburguesa-cenital',
    material: 'pan',
    file: 'pan-hamburguesa-cenital.webp',
    cx: 772,
    cy: 468,
    pxPerMm: 7.8,
    surface: { kind: 'dome', radiusMm: 72, bow: 0.13 },
    zone: { kind: 'ellipse', rx: 335, ry: 340 },
    light: [-0.35, -0.94],
    defaultLongMm: 80,
    complianceMm: 20,
    photoBlurPx: 0.25,
    photoNoise: 2.2,
    burnTexture: { file: 'texturas/pan-quemado.webp', texPxPerMm: 60 },
  },
  'hielo-negroni-cenital': {
    id: 'hielo-negroni-cenital',
    material: 'hielo',
    file: 'hielo-negroni-cenital.webp',
    cx: 743,
    cy: 492,
    pxPerMm: 10.4,
    surface: { kind: 'flat' },
    zone: { kind: 'rect', hw: 225, hh: 220 },
    light: [0.55, -0.83],
    defaultLongMm: 38,
    complianceMm: 100,
    photoBlurPx: 0.8,
    photoNoise: 2.5,
  },
  'fruta-piel-naranja': {
    id: 'fruta-piel-naranja',
    material: 'fruta',
    file: 'fruta-piel-naranja.webp',
    cx: 738,
    cy: 548,
    pxPerMm: 16,
    surface: { kind: 'flat' },
    zone: { kind: 'ellipse', rx: 470, ry: 175 },
    light: [-0.6, -0.8],
    defaultLongMm: 54,
    complianceMm: 100,
    photoBlurPx: 0.4,
    photoNoise: 2,
    colorClip: 'citrusPeel',
    burnTexture: { file: 'texturas/piel-quemada.webp', texPxPerMm: 18 },
  },
  'ceramica-base-bowl': {
    id: 'ceramica-base-bowl',
    material: 'ceramica',
    file: 'ceramica-base-bowl.webp',
    // Centro del disco plano de la base (dentro del pie torneado), visto en perspectiva.
    cx: 755,
    cy: 398,
    pxPerMm: 7.3,
    surface: { kind: 'flat', foreshorten: 0.85, converge: 0.0028 },
    zone: { kind: 'ellipse', rx: 258, ry: 218 },
    light: [-0.85, -0.53],
    defaultLongMm: 80,
    complianceMm: 100,
    photoBlurPx: 0.35,
    photoNoise: 2.5,
    // Zoom sobre la base: la marca es la protagonista.
    crop: { x: 215, y: 38, w: 1080, h: 720 },
  },
  'ceramica-taza-franja': {
    id: 'ceramica-taza-franja',
    material: 'ceramica',
    file: 'ceramica-taza-franja.webp',
    cx: 755,
    cy: 650,
    pxPerMm: 11.9,
    surface: { kind: 'cylinderV', radiusMm: 45 },
    zone: { kind: 'rect', hw: 380, hh: 200 },
    light: [-0.97, -0.24],
    defaultLongMm: 40,
    complianceMm: 15,
    photoBlurPx: 0.6,
    photoNoise: 2.5,
  },
  'lacre-sobre': {
    id: 'lacre-sobre',
    material: 'lacre',
    file: 'lacre-sobre.webp',
    // Disco plano del lacre (dentro del borde de cera), visto desde arriba. Lacre de ~30 mm.
    cx: 768,
    cy: 500,
    pxPerMm: 20.3,
    surface: { kind: 'flat' },
    zone: { kind: 'ellipse', rx: 284, ry: 290 },
    light: [0.9, -0.43],
    defaultLongMm: 40,
    complianceMm: 100,
    photoBlurPx: 0.3,
    photoNoise: 1.8,
  },
  'jabon-artesanal': {
    id: 'jabon-artesanal',
    material: 'jabon',
    file: 'jabon-artesanal.webp',
    // Pan de jabón de ~9 cm de largo, cara superior plana.
    cx: 760,
    cy: 507,
    pxPerMm: 11.3,
    surface: { kind: 'flat' },
    zone: { kind: 'rect', hw: 455, hh: 275 },
    light: [-0.6, -0.8],
    defaultLongMm: 50,
    complianceMm: 100,
    photoBlurPx: 0.4,
    photoNoise: 1.6,
  },
  'chocolate-alfajor': {
    id: 'chocolate-alfajor',
    material: 'chocolate',
    file: 'chocolate-alfajor.webp',
    // Tapa del alfajor de ~7 cm, apenas abombada.
    cx: 752,
    cy: 508,
    pxPerMm: 10.4,
    surface: { kind: 'dome', radiusMm: 160 },
    zone: { kind: 'ellipse', rx: 315, ry: 315 },
    light: [-0.55, -0.83],
    defaultLongMm: 45,
    complianceMm: 6,
    photoBlurPx: 0.4,
    photoNoise: 1.4,
  },
  'chocolate-alfajor-sello': {
    id: 'chocolate-alfajor-sello',
    material: 'chocolate-relieve',
    file: 'chocolate-alfajor-sello.webp',
    // Hueco redondo del sello (~34 mm) en la tapa del alfajor; el logo va en relieve adentro.
    cx: 753,
    cy: 489,
    pxPerMm: 10.5,
    surface: { kind: 'flat' },
    zone: { kind: 'ellipse', rx: 138, ry: 138 },
    light: [-0.6, -0.8],
    defaultLongMm: 26,
    complianceMm: 100,
    photoBlurPx: 0.4,
    photoNoise: 1.4,
    // Zoom sobre el alfajor: la marca es la protagonista.
    crop: { x: 117, y: 65, w: 1272, h: 848 },
  },
  'cuerina-agenda': {
    id: 'cuerina-agenda',
    material: 'cuerina',
    file: 'cuerina-agenda.webp',
    // Tapa de agenda de 15 × 21 cm; la zona evita la costura.
    cx: 761,
    cy: 506,
    pxPerMm: 4.5,
    surface: { kind: 'flat' },
    zone: { kind: 'rect', hw: 290, hh: 420 },
    light: [-0.5, -0.87],
    defaultLongMm: 60,
    complianceMm: 100,
    photoBlurPx: 0.35,
    photoNoise: 1.6,
    // Zoom sobre la tapa: la marca es la protagonista.
    crop: { x: 281, y: 186, w: 960, h: 640 },
  },
  'carton-gris-presion': {
    id: 'carton-gris-presion',
    material: 'carton-presion',
    file: 'carton-gris.webp',
    // Tapa de caja de ~20 × 13,5 cm.
    cx: 770,
    cy: 508,
    pxPerMm: 5.73,
    surface: { kind: 'flat' },
    zone: { kind: 'rect', hw: 540, hh: 360 },
    light: [-0.6, -0.8],
    defaultLongMm: 80,
    complianceMm: 100,
    photoBlurPx: 0.35,
    photoNoise: 1.8,
  },
  'carton-kraft-presion': {
    id: 'carton-kraft-presion',
    material: 'carton-presion',
    file: 'carton-kraft.webp',
    cx: 766,
    cy: 516,
    pxPerMm: 5.7,
    surface: { kind: 'flat' },
    zone: { kind: 'rect', hw: 540, hh: 370 },
    light: [-0.6, -0.8],
    defaultLongMm: 80,
    complianceMm: 100,
    photoBlurPx: 0.4,
    photoNoise: 1.8,
  },
};

/** Escenas que repiten la foto de otra con otro marcado (cartón con calor). */
for (const base of ['carton-gris', 'carton-kraft']) {
  const src = MOCKUP_SCENES[`${base}-presion`];
  MOCKUP_SCENES[`${base}-calor`] = { ...src, id: `${base}-calor`, material: 'carton-calor' };
}

/** Escena por defecto según el uso del generador o el material. */
export function resolveSceneId(usoOrMaterial: string | undefined | null): string | null {
  const k = (usoOrMaterial || '').toLowerCase();
  if (k === 'para-hielo' || k === 'hielo') return 'hielo-negroni-cenital';
  if (k === 'para-fruta' || k === 'fruta') return 'fruta-piel-naranja';
  if (k === 'para-pan' || k === 'pan') return 'pan-hamburguesa-cenital';
  if (k === 'para-ceramica' || k === 'ceramica') return 'ceramica-base-bowl';
  if (k === 'para-lacre' || k === 'lacre') return 'lacre-sobre';
  if (k === 'madera') return 'madera-natural';
  if (k === 'cuero') return 'cuero-natural';
  if (k === 'para-jabon' || k === 'jabon') return 'jabon-artesanal';
  if (k === 'para-chocolate' || k === 'chocolate') return 'chocolate-alfajor';
  if (k === 'chocolate-sello' || k === 'chocolate-relieve') return 'chocolate-alfajor-sello';
  if (k === 'para-cuerina' || k === 'cuerina') return 'cuerina-agenda';
  // Packaging: kraft con calor por defecto (el cartón sin forrar se marca en caliente).
  if (k === 'para-packaging' || k === 'carton' || k === 'cartón' || k === 'carton-kraft') return 'carton-kraft-calor';
  if (k === 'carton-gris') return 'carton-gris-calor';
  if (MOCKUP_SCENES[k]) return k;
  return null;
}
