/**
 * Efecto de cada material sobre la región de la foto donde va el sello.
 *
 * Todos reciben la máscara del logo ya proyectada sobre la superficie y con el
 * contacto aplicado (0 = no toca, 1 = marca completa) y devuelven el RGB nuevo
 * de la región. La mezcla final con la foto y el grano los hace `render.ts`.
 */
import {
  blur,
  clamp,
  clamp01,
  distanceInside,
  gradient,
  luminance,
  mix,
  pixelNoise,
  sample1,
  sampleRgb,
  smoothstep,
  valueNoise,
} from './raster';
import type { SceneMaterial } from './scenes';

/**
 * Cómo “apoya” el sello en cada material (lo que hace que la marca no sea perfecta):
 * - wobble: el borde del trazo se corre un poco (fibras, miga, poros), en mm.
 * - tilt: el sello nunca entra 100% derecho; un lado marca más que el otro.
 * - pressureNoise: zonas de la pieza más altas o más bajas (presión despareja).
 * - reliefK: lo alto de la textura de la foto (miga, poros, arcilla) toca más.
 * - fade: rango de presión en el que la marca pasa de no verse a verse completa.
 */
export const MATERIAL_FEEL: Record<
  SceneMaterial,
  {
    wobbleMm: number;
    wobbleScaleMm: number;
    tilt: number;
    pressureNoise: number;
    pressureScaleMm: number;
    reliefK: number;
    fade: [number, number];
  }
> = {
  pan: { wobbleMm: 0.12, wobbleScaleMm: 0.9, tilt: 0.14, pressureNoise: 0.2, pressureScaleMm: 9, reliefK: 1.6, fade: [0.15, 0.7] },
  fruta: { wobbleMm: 0.14, wobbleScaleMm: 0.6, tilt: 0.28, pressureNoise: 0.28, pressureScaleMm: 4, reliefK: 2.8, fade: [0.22, 0.88] },
  hielo: { wobbleMm: 0.08, wobbleScaleMm: 1.2, tilt: 0.08, pressureNoise: 0.1, pressureScaleMm: 8, reliefK: 0, fade: [0.1, 0.7] },
  // La cera caliente copia todo el grabado: casi sin irregularidad, salvo presión algo despareja.
  // Chocolate con sello de disco: como el lacre, el chocolate tibio copia todo el grabado.
  'chocolate-relieve': { wobbleMm: 0.02, wobbleScaleMm: 0.5, tilt: 0.06, pressureNoise: 0.06, pressureScaleMm: 10, reliefK: 0, fade: [0.05, 0.5] },
  lacre: { wobbleMm: 0.02, wobbleScaleMm: 0.5, tilt: 0.08, pressureNoise: 0.08, pressureScaleMm: 10, reliefK: 0, fade: [0.05, 0.5] },
  ceramica: { wobbleMm: 0.04, wobbleScaleMm: 0.45, tilt: 0.08, pressureNoise: 0.06, pressureScaleMm: 8, reliefK: 0.3, fade: [0.02, 0.3] },
  // Madera y cuero: superficie plana y firme, el sello apoya parejo. El borde irregular lo da el efecto.
  madera: { wobbleMm: 0.03, wobbleScaleMm: 0.5, tilt: 0.05, pressureNoise: 0.04, pressureScaleMm: 10, reliefK: 0, fade: [0.02, 0.3] },
  cuero: { wobbleMm: 0.02, wobbleScaleMm: 0.5, tilt: 0.05, pressureNoise: 0.04, pressureScaleMm: 10, reliefK: 0, fade: [0.02, 0.3] },
  // Jabón: blando, el borde cede un poco y la presión no es pareja.
  jabon: { wobbleMm: 0.04, wobbleScaleMm: 1.2, tilt: 0.04, pressureNoise: 0.02, pressureScaleMm: 8, reliefK: 0, fade: [0.04, 0.4] },
  // Chocolate: el bronce tibio funde la superficie; copia bien el dibujo.
  chocolate: { wobbleMm: 0.03, wobbleScaleMm: 0.6, tilt: 0.1, pressureNoise: 0.08, pressureScaleMm: 8, reliefK: 0, fade: [0.04, 0.4] },
  cuerina: { wobbleMm: 0.02, wobbleScaleMm: 0.5, tilt: 0.06, pressureNoise: 0.05, pressureScaleMm: 10, reliefK: 0, fade: [0.02, 0.3] },
  // Cartón: fibra del papel, el borde no queda perfecto.
  'carton-presion': { wobbleMm: 0.04, wobbleScaleMm: 0.5, tilt: 0.1, pressureNoise: 0.08, pressureScaleMm: 9, reliefK: 0, fade: [0.03, 0.35] },
  'carton-calor': { wobbleMm: 0.025, wobbleScaleMm: 0.45, tilt: 0.14, pressureNoise: 0.12, pressureScaleMm: 7, reliefK: 0, fade: [0.04, 0.4] },
};

export interface MaterialCtx {
  w: number;
  h: number;
  /** RGB original de la región (0-255), intercalado. No se modifica. */
  rgb: Float32Array;
  /** Máscara del logo con contacto aplicado (0-1). */
  mask: Float32Array;
  /** Píxeles por mm. */
  ppm: number;
  /** Dirección hacia la luz (normalizada, plano de la imagen). */
  light: [number, number];
  /** Origen de la región dentro de la foto (para que el ruido no dependa del recorte). */
  ox: number;
  oy: number;
  seed: number;
  /** Textura real de quemado (pan, piel): color en el punto (x, y) de la región. */
  burnTex?: (x: number, y: number, out: [number, number, number]) => void;
  /**
   * Seno del ángulo entre la cámara y la normal de la superficie (0 = vista desde arriba).
   * Con la pieza inclinada se ve la pared del fondo del hueco y no la de adelante.
   */
  viewTiltSin?: number;
}

/**
 * Aplica luz/sombra sin saturar: las sombras multiplican (oscurecen el color), pero las luces
 * aclaran hacia un blanco cálido neutro, como un reflejo real. Multiplicar un color ya saturado
 * (naranja) por más de 1 lo vuelve “neón”.
 */
function shadeNatural(rgb: [number, number, number], s: number, highlightStrength = 0.55): void {
  if (s <= 1) {
    rgb[0] *= s;
    rgb[1] *= s;
    rgb[2] *= s;
    return;
  }
  const t = clamp01((s - 1) * highlightStrength);
  rgb[0] = mix(rgb[0], 246, t);
  rgb[1] = mix(rgb[1], 236, t);
  rgb[2] = mix(rgb[2], 222, t);
}

type Relief = {
  /** Altura en mm (negativa dentro del hundimiento). */
  z: Float32Array;
  /** Cambio de iluminación por la pendiente (≈ -1..1). */
  shade: Float32Array;
  /** Pendientes en mm/mm (para refracción). */
  sx: Float32Array;
  sy: Float32Array;
};

/** Relieve hundido a partir de la máscara: perfil del borde, profundidad y reborde opcional. */
function debossRelief(
  ctx: MaterialCtx,
  opts: { profileMm: number; depthMm: number; rimMm?: number; rimHeightMm?: number },
): Relief {
  const { w, h, mask, ppm, light } = ctx;
  const n = w * h;
  const prof = blur(mask, w, h, opts.profileMm * ppm);
  const z = new Float32Array(n);
  for (let p = 0; p < n; p++) {
    const t = prof[p];
    z[p] = -opts.depthMm * (t * t * (3 - 2 * t));
  }
  if (opts.rimMm && opts.rimHeightMm) {
    const wide = blur(mask, w, h, opts.rimMm * ppm);
    for (let p = 0; p < n; p++) {
      const rim = clamp01(wide[p] * 1.6 - prof[p] * 1.4);
      z[p] += rim * opts.rimHeightMm;
    }
  }
  const { gx, gy } = gradient(z, w, h);
  const shade = new Float32Array(n);
  const sx = new Float32Array(n);
  const sy = new Float32Array(n);
  for (let p = 0; p < n; p++) {
    sx[p] = gx[p] * ppm;
    sy[p] = gy[p] * ppm;
    shade[p] = -(sx[p] * light[0] + sy[p] * light[1]);
  }
  return { z, shade, sx, sy };
}

/**
 * Sombra que la pared del hundimiento proyecta sobre el fondo: la parte del fondo
 * pegada a la pared del lado de la luz queda a la sombra. Es lo que da profundidad.
 */
function castShadow(ctx: MaterialCtx, floor: Float32Array, lengthMm: number, softMm: number): Float32Array {
  const { w, h, ppm, light } = ctx;
  const d = lengthMm * ppm;
  const sh = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      const f = floor[p];
      if (f < 0.01) continue;
      // Si hacia la luz, a esta distancia, ya no hay hueco, una pared tapa la luz.
      let blocked = 0;
      for (let k = 1; k <= 3; k++) {
        const t = (d * k) / 3;
        const q = sample1(floor, w, h, x + light[0] * t, y + light[1] * t, 0);
        blocked = Math.max(blocked, (1 - q) * (1 - (k - 1) * 0.25));
      }
      sh[p] = f * blocked;
    }
  }
  return blur(sh, w, h, softMm * ppm);
}

/** Detalle fino de la foto (luminancia / luminancia suavizada). */
function photoDetail(ctx: MaterialCtx, sigmaMm: number): { lum: Float32Array; detail: Float32Array; lumSoft: Float32Array } {
  const { w, h, rgb, ppm } = ctx;
  const lum = luminance(rgb, w * h);
  const lumSoft = blur(lum, w, h, sigmaMm * ppm);
  const detail = new Float32Array(w * h);
  for (let p = 0; p < detail.length; p++) detail[p] = lum[p] / Math.max(8, lumSoft[p]);
  return { lum, detail, lumSoft };
}

/**
 * Micro relieve dentro de la marca (ampollas de la corteza, poros tostados): devuelve
 * cuánta luz extra recibe cada punto (≈ -1..1) según la luz de la escena.
 */
function microBumps(ctx: MaterialCtx, mask: Float32Array, scaleMm: number, fine: number): Float32Array {
  const { w, h, ppm, light, ox, oy, seed } = ctx;
  const out = new Float32Array(w * h);
  const s1 = Math.max(2.5, scaleMm * ppm);
  const s2 = Math.max(2, scaleMm * ppm * 0.45);
  const e = Math.max(1, s2 * 0.35);
  const hgt = (x: number, y: number) => valueNoise(x, y, s1, seed + 201) + fine * valueNoise(x, y, s2, seed + 211);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      if (mask[p] < 0.02) continue;
      const nx = x + ox;
      const ny = y + oy;
      // La cara que mira a la luz se aclara; la otra se oscurece.
      out[p] = (hgt(nx + light[0] * e, ny + light[1] * e) - hgt(nx - light[0] * e, ny - light[1] * e)) * 1.4;
    }
  }
  return out;
}

/** Borde irregular de quemado: la marca no queda con filo de vector. */
function irregularCore(ctx: MaterialCtx, sharpMm: number, noiseAmp: number, lo = 0.3, hi = 0.7): Float32Array {
  const { w, h, mask, ppm, ox, oy, seed } = ctx;
  const m = blur(mask, w, h, sharpMm * ppm);
  const out = new Float32Array(w * h);
  const scale = Math.max(2, 0.35 * ppm);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      if (m[p] <= 0.001) continue;
      const nz = valueNoise(x + ox, y + oy, scale, seed) * noiseAmp;
      out[p] = smoothstep(lo, hi, m[p] + nz) * Math.min(1, mask[p] * 4 + m[p]);
    }
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Pan: quemado oscuro, halo tostado, corteza mate dentro de la marca  */
/* ------------------------------------------------------------------ */
/**
 * Quemado con hierro caliente (pan, cáscara): núcleo casi negro y manchado,
 * borde que “sangra” hacia afuera de forma despareja y halo tostado.
 */
function burnLayers(ctx: MaterialCtx, o: { bleedMm: number; haloMm: number; coreSharpMm?: number }) {
  const { w, h, mask, ppm, ox, oy, seed } = ctx;
  const n = w * h;
  const core = irregularCore(ctx, o.coreSharpMm ?? 0.12, 0.12);
  // El calor se escapa un poco por fuera del trazo, más en unos lados que en otros.
  const bleedSrc = blur(mask, w, h, o.bleedMm * ppm);
  const haloSrc = blur(mask, w, h, o.haloMm * ppm);
  const bleed = new Float32Array(n);
  const halo = new Float32Array(n);
  const char = new Float32Array(n);
  const s1 = Math.max(2, 0.5 * ppm);
  const s2 = Math.max(2, 0.15 * ppm);
  const s3 = Math.max(2, 2.5 * ppm);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      if (haloSrc[p] < 0.003) continue;
      const nx = x + ox;
      const ny = y + oy;
      const edgeN = valueNoise(nx, ny, s1, seed + 5);
      bleed[p] = smoothstep(0.18, 0.55, bleedSrc[p] + edgeN * 0.12) * (1 - core[p]);
      halo[p] = clamp01(haloSrc[p] * (0.75 + 0.35 * valueNoise(nx, ny, s3, seed + 9)));
      // Manchas del quemado: zonas más negras y otras más marrones.
      char[p] = clamp01(
        0.55 + 0.3 * valueNoise(nx, ny, s1, seed + 13) + 0.22 * valueNoise(nx, ny, s2, seed + 17),
      );
    }
  }
  return { core, bleed, halo, char };
}

/** Cuánto varía la intensidad del quemado del pan entre zonas (0 = parejo, 1 = bien desparejo). */
const BURN_VARIATION = 0.22;

function applyPan(ctx: MaterialCtx): Float32Array {
  const { w, h, rgb, mask, ppm, ox, oy, seed } = ctx;
  const n = w * h;
  const out = new Float32Array(rgb);
  const { detail, lum, lumSoft } = photoDetail(ctx, 1.0);

  // Contorno: apenas redondeado por el calor y con una irregularidad mínima (la miga cede despareja).
  const sd = signedDistance(mask, w, h, 0.07 * ppm);
  const edgeAmp = 0.07 * ppm;
  const edgeScale = Math.max(3, 0.55 * ppm);
  const core = new Float32Array(n);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      let d = sd[p];
      if (d > -8 && d < 8) d += edgeAmp * valueNoise(x + ox, y + oy, edgeScale, seed + 7);
      sd[p] = d;
      core[p] = smoothstep(-1, 1, d);
    }
  }

  // El pan se hunde bajo el hierro y la corteza de alrededor baja con él (hombro ancho y blando):
  // eso es lo que hace que la marca quede metida en el pan y no apoyada encima.
  const shoulderPx = 0.9 * ppm;
  const z = new Float32Array(n);
  for (let p = 0; p < n; p++) z[p] = -1.15 * smoothstep(-shoulderPx, 0.45 * ppm, sd[p]);
  const lit = heightLighting(ctx, blur(z, w, h, 0.22 * ppm), 50);
  const bumps = microBumps(ctx, core, 0.6, 0.3);

  const haloPx = 2.1 * ppm;
  const rimPx = 0.45 * ppm;
  const heatPx = 9 * ppm;
  const haloVarPx = 2.4 * ppm;
  const tex: [number, number, number] = [0, 0, 0];
  const px: [number, number, number] = [0, 0, 0];

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      const i = p * 3;
      const c = core[p];
      const dist = Math.max(0, -sd[p]);
      const nx = x + ox;
      const ny = y + oy;
      // Aro tostado: más ancho de un lado que del otro (el hierro no calienta parejo).
      const hv = 0.5 + 0.95 * (0.5 + 0.5 * valueNoise(nx, ny, haloVarPx, seed + 3));
      const halo = dist < haloPx * 8 ? Math.exp(-dist / (haloPx * hv)) : 0;
      if (c <= 0.001 && halo < 0.01 && Math.abs(lit[p] - 1) < 0.004) continue;
      const d = clamp(detail[p], 0.72, 1.25);
      let r = rgb[i];
      let g = rgb[i + 1];
      let b = rgb[i + 2];
      // Tostado alrededor: oscurece la corteza sin taparla (multiplica: los brillos del pan siguen).
      r *= 1 - 0.46 * halo;
      g *= 1 - 0.7 * halo;
      b *= 1 - 0.84 * halo;
      const hNear = Math.pow(halo, 2.4);
      r = mix(r, 96 * d, hNear * 0.7);
      g = mix(g, 36 * d, hNear * 0.7);
      b = mix(b, 12 * d, hNear * 0.7);

      if (c > 0.001) {
        let br = 70;
        let bg = 36;
        let bb = 18;
        if (ctx.burnTex) {
          ctx.burnTex(x, y, tex);
          const tl = 0.3 * tex[0] + 0.59 * tex[1] + 0.11 * tex[2];
          br = mix(tl, tex[0], 0.75) * 1.2 + 10;
          bg = mix(tl, tex[1], 0.75) * 1.12 + 4;
          bb = mix(tl, tex[2], 0.75) * 1.0 + 2;
        }
        // Mitad textura de quemado, mitad la propia corteza oscurecida: la marca es parte del pan.
        br = mix(br, rgb[i] * 0.36 + 6, 0.5);
        bg = mix(bg, rgb[i + 1] * 0.25 + 3, 0.5);
        bb = mix(bb, rgb[i + 2] * 0.22 + 2, 0.5);
        // Borde del trazo casi negro, centro marrón; zonas que marcaron un poco más o menos.
        const inner = smoothstep(0, rimPx, sd[p]);
        const heat = 0.5 + 0.5 * valueNoise(nx, ny, heatPx, seed + 101);
        // La luz propia del pan (zonas claras y oscuras de la foto) se conserva dentro de la marca.
        const photoLight = clamp(lumSoft[p] / 140, 0.75, 1.3);
        const bump = bumps[p];
        const tone =
          mix(0.45, 0.9, inner) * mix(0.82, 1.2, heat) * photoLight * d * (1 + clamp(bump * 0.22, -0.18, 0.24));
        br *= tone;
        bg *= tone;
        bb *= tone;
        // Corteza quemada y brillante: reflejos ámbar del relieve y los reflejos reales de la foto.
        const glint = clamp01(Math.pow(Math.max(0, bump), 2.6) * 0.7);
        br = mix(br, 196, glint * 0.2);
        bg = mix(bg, 124, glint * 0.2);
        bb = mix(bb, 62, glint * 0.2);
        const photoSpec = clamp01(Math.max(0, lum[p] - lumSoft[p] * 1.07) / 75);
        br = mix(br, 238, photoSpec * 0.5);
        bg = mix(bg, 212, photoSpec * 0.5);
        bb = mix(bb, 180, photoSpec * 0.5);
        const cc = c * mix(0.9, 0.98, heat);
        r = mix(r, br, cc);
        g = mix(g, bg, cc);
        b = mix(b, bb, cc);
      }
      px[0] = r;
      px[1] = g;
      px[2] = b;
      // Relieve: sombra del lado de la luz, y el hombro que mira a la luz brilla (corteza pincelada).
      shadeNatural(px, clamp(mix(1, lit[p], 0.75), 0.6, 1.4), 0.65);
      out[i] = px[0];
      out[i + 1] = px[1];
      out[i + 2] = px[2];
    }
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Fruta: tostado sobre la piel, poros visibles, brillo de aceite      */
/* ------------------------------------------------------------------ */
function applyFruta(ctx: MaterialCtx): Float32Array {
  const { w, h, rgb } = ctx;
  const n = w * h;
  const out = new Float32Array(rgb);
  const { core, bleed, halo, char } = burnLayers(ctx, { bleedMm: 0.22, haloMm: 1.0, coreSharpMm: 0.05 });
  const { lum, lumSoft, detail } = photoDetail(ctx, 0.5);
  const bumps = microBumps(ctx, ctx.mask, 0.6, 0.35);
  const dIn = distanceInside(ctx.mask, w, h, 0.5, false);
  const rimPx = 0.4 * ctx.ppm;
  const relief = debossRelief(ctx, { profileMm: 0.2, depthMm: 0.6 });
  const shadow = castShadow(ctx, core, 0.3, 0.08);
  const tex: [number, number, number] = [0, 0, 0];
  const px: [number, number, number] = [0, 0, 0];

  for (let p = 0, i = 0; p < n; p++, i += 3) {
    const c0 = core[p];
    const bl = bleed[p];
    const hl = clamp01(halo[p] * 1.25 - c0 * 0.4);
    if (c0 <= 0.001 && hl <= 0.003 && bl <= 0.003) continue;
    // Los poros (más oscuros que su entorno) quedan hundidos: el sello los toca menos.
    const pore = clamp01((1 - detail[p]) * 3.5);
    const c = c0 * (1 - 0.4 * pore);
    const d = clamp(detail[p], 0.75, 1.2);
    let r = rgb[i];
    let g = rgb[i + 1];
    let b = rgb[i + 2];
    const L = 0.299 * r + 0.587 * g + 0.114 * b;
    // Halo: la piel alrededor se tuesta hacia un marrón apagado (baja la saturación, no la sube).
    r = mix(r, L * 0.84, hl * 0.78);
    g = mix(g, L * 0.5, hl * 0.78);
    b = mix(b, L * 0.26, hl * 0.78);
    // Borde que sangra: marrón tostado, no naranja vivo.
    r = mix(r, 118 * d, bl * 0.6);
    g = mix(g, 60 * d, bl * 0.6);
    b = mix(b, 26 * d, bl * 0.6);
    // Núcleo: textura real de piel quemada recortada con el logo, llevada a marrón.
    if (ctx.burnTex) {
      ctx.burnTex(p % w, (p / w) | 0, tex);
      // Borde del trazo casi negro; centro marrón con los poros a la vista.
      const inner = smoothstep(0, rimPx, dIn[p]);
      const bump = bumps[p];
      const dt = clamp(d, 0.8, 1.2) * mix(0.42, 0.8, inner) * (1 + clamp(bump * 0.34, -0.3, 0.4));
      let fr = (tex[0] * 1.55 + 24) * dt;
      let fg = (tex[1] * 1.05 + 9) * dt;
      let fb = (tex[2] * 0.65 + 3) * dt;
      // Brillo del aceite sobre los poros tostados.
      const glint = clamp01(Math.pow(Math.max(0, bump), 2.8) * 0.7);
      fr = mix(fr, 232, glint * 0.3);
      fg = mix(fg, 196, glint * 0.3);
      fb = mix(fb, 150, glint * 0.3);
      r = mix(r, fr, c);
      g = mix(g, fg, c);
      b = mix(b, fb, c);
    } else {
      const k = char[p];
      r = mix(r, mix(96, 34, k) * d, c);
      g = mix(g, mix(44, 17, k) * d, c);
      b = mix(b, mix(14, 8, k) * d, c);
    }
    px[0] = r;
    px[1] = g;
    px[2] = b;
    // Relieve: sombras multiplican; luces aclaran hacia blanco cálido (no neón).
    const s = (1 + clamp(relief.shade[p] * 0.7, -0.4, 0.3)) * (1 - 0.3 * shadow[p]);
    shadeNatural(px, s, 0.35);
    // Brillo del aceite dentro de la marca: reflejo neutro y suave.
    const spec = clamp01((Math.max(0, lum[p] - lumSoft[p] * 1.08) / 90) * c);
    px[0] = mix(px[0], 236, spec * 0.5);
    px[1] = mix(px[1], 226, spec * 0.5);
    px[2] = mix(px[2], 212, spec * 0.5);
    out[i] = px[0];
    out[i + 1] = px[1];
    out[i + 2] = px[2];
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Cerámica horneada: impresión profunda vista en perspectiva           */
/* ------------------------------------------------------------------ */
function applyCeramica(ctx: MaterialCtx): Float32Array {
  const { w, h, rgb, ppm, light, ox, oy, seed } = ctx;
  const n = w * h;
  const out = new Float32Array(rgb);
  // Impresión en arcilla hecha a mano: silueta apenas redondeada y con una irregularidad mínima
  // (la arcilla cede despareja), y profundidad que cambia un poco de un lado al otro.
  const sd = signedDistance(ctx.mask, w, h);
  const edgeAmp = 0.055 * ppm;
  const edgeScale = Math.max(3, 0.7 * ppm);
  const mask = new Float32Array(n);
  const depthVar = new Float32Array(n);
  const depthScale = 7 * ppm;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      let d = sd[p];
      if (d > -8 && d < 8) d += edgeAmp * valueNoise(x + ox, y + oy, edgeScale, seed + 7);
      sd[p] = d;
      mask[p] = smoothstep(-0.7, 0.7, d);
      depthVar[p] = 1 + 0.25 * valueNoise(x + ox, y + oy, depthScale, seed + 5);
    }
  }
  const depthMm = 1.8;
  const tilt = ctx.viewTiltSin ?? 0;
  // Con la pieza inclinada se ve la pared de atrás del hueco (arriba de cada trazo).
  const wallPx0 = depthMm * ppm * tilt;
  const lipPx0 = Math.max(2.5, 0.55 * ppm);
  // Fondo visible: el hueco, menos la franja tapada por la pared de atrás.
  const floorVis = new Float32Array(n);
  const wall = new Float32Array(n);
  const lip = new Float32Array(n);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      const m = mask[p];
      if (m < 0.01) continue;
      const wallPx = wallPx0 * depthVar[p];
      const above = wallPx > 0 ? sample1(mask, w, h, x, y - wallPx, 0) : 1;
      floorVis[p] = Math.min(m, above);
      wall[p] = clamp01(m - above);
      // Pared que mira a la luz (del lado contrario): se aclara, más cerca del canto.
      const lipPx = lipPx0 * depthVar[p];
      const away1 = 1 - sample1(mask, w, h, x - light[0] * lipPx * 0.5, y - light[1] * lipPx * 0.5, 1);
      const away2 = 1 - sample1(mask, w, h, x - light[0] * lipPx, y - light[1] * lipPx, 1);
      lip[p] = m * Math.max(away1, away2 * 0.55);
    }
  }
  // Sombra que proyecta la pared del lado de la luz sobre el fondo.
  const shadow = castShadow({ ...ctx, mask }, floorVis, 1.0, 0.15);
  // Paredes redondeadas (arcilla cocida): nada de filos de un píxel.
  // (Sin desenfocar el canto iluminado: a esta escala se lavaría.)
  const lipSoft = lip;
  const wallSoft = blur(wall, w, h, 0.06 * ppm);
  const px: [number, number, number] = [0, 0, 0];
  const aoPx = 0.45 * ppm;

  for (let p = 0, i = 0; p < n; p++, i += 3) {
    const m = mask[p];
    const lp = lipSoft[p];
    const wl = wallSoft[p];
    if (m < 0.01 && lp < 0.01 && wl < 0.01) continue;
    let s = 1;
    // Fondo: conserva el grano; se oscurece cerca de las paredes (oclusión).
    const ao = floorVis[p] * (1 - smoothstep(0, aoPx, Math.max(0, sd[p]))) * 0.16 * (1 - lp);
    s *= 1 - ao - floorVis[p] * 0.09 * (1 - lp);
    s *= 1 - 0.46 * shadow[p];
    s *= 1 - 0.68 * wl;
    px[0] = rgb[i];
    px[1] = rgb[i + 1];
    px[2] = rgb[i + 2];
    // Sombra cálida sobre arcilla: el azul baja más que el rojo (no queda gris).
    if (s < 1) {
      px[0] *= Math.pow(s, 0.85);
      px[1] *= s;
      px[2] *= Math.pow(s, 1.3);
    }
    // Pared iluminada: arcilla más clara, no un filo blanco.
    shadeNatural(px, 1 + 0.9 * lp, 0.62);
    out[i] = px[0];
    out[i + 1] = px[1];
    out[i + 2] = px[2];
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Hielo: hundimiento derretido, refracción, brillos de agua           */
/* ------------------------------------------------------------------ */
function applyHielo(ctx: MaterialCtx): Float32Array {
  const { w, h, rgb, mask, ppm, light, ox, oy, seed } = ctx;
  const n = w * h;
  const out = new Float32Array(rgb);
  // El bronce caliente derrite: paredes anchas y redondeadas, no un corte fino.
  const relief = debossRelief(ctx, { profileMm: 0.4, depthMm: 1.4 });
  const floor = blur(mask, w, h, 0.28 * ppm);
  // Alrededor del hueco el hielo queda más blanco/lechoso (agua que se vuelve a congelar).
  const ringWide = blur(mask, w, h, 1.4 * ppm);
  const ringNear = blur(mask, w, h, 0.45 * ppm);
  const refractPx = 1.4 * ppm;
  const px: [number, number, number] = [0, 0, 0];

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      const i = p * 3;
      const f = floor[p];
      const sh = relief.shade[p];
      const slope = Math.hypot(relief.sx[p], relief.sy[p]);
      const ring = clamp01((ringWide[p] - ringNear[p] * 0.9) * 2.2) *
        (0.7 + 0.3 * valueNoise(x + ox, y + oy, 0.6 * ppm, seed + 3));
      if (f < 0.002 && slope < 0.002 && ring < 0.003) continue;
      // Refracción: lo que se ve a través del hueco se desplaza según la pendiente.
      sampleRgb(rgb, w, h, x - relief.sx[p] * refractPx, y - relief.sy[p] * refractPx, px);
      let r = px[0];
      let g = px[1];
      let b = px[2];
      // Película de agua en el fondo: un poco más clara y lechosa, con variación suave.
      // El fondo derretido queda esmerilado: se lee la marca aunque el trago sea oscuro.
      const film = f * (0.15 + 0.05 * valueNoise(x + ox, y + oy, 0.8 * ppm, seed));
      r = mix(r, 235, film);
      g = mix(g, 215, film);
      b = mix(b, 200, film);
      // Bordes: reflejo fino y nítido del lado de la luz y línea oscura del otro.
      const lit = clamp01(sh * 1.3);
      const spec = Math.pow(lit, 2.4) * 255;
      const dark = clamp01(-sh * 1.3) * 0.4;
      // Reflexión interna en las paredes del hueco (el borde brilla).
      const edge = clamp01(slope * 0.9) * 0.11;
      r = r * (1 - dark) + spec + edge * 255;
      g = g * (1 - dark) + spec * 0.95 + edge * 240;
      b = b * (1 - dark) + spec * 0.88 + edge * 225;
      // Aro lechoso alrededor de la marca.
      r = mix(r, 225, ring * 0.2);
      g = mix(g, 212, ring * 0.2);
      b = mix(b, 205, ring * 0.2);
      // Micro irregularidad del derretido.
      const jitter = 1 + pixelNoise(x + ox, y + oy, seed) * 0.02 * f;
      out[i] = r * jitter;
      out[i + 1] = g * jitter;
      out[i + 2] = b * jitter;
      void light;
    }
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Lacre: el sello está grabado, así que en la cera el logo queda       */
/* en relieve. La cera brilla: el relieve se lee por los reflejos.      */
/* ------------------------------------------------------------------ */
/**
 * Relieve hacia afuera (lacre y chocolate marcado con sello de disco).
 * - heightMm: alto del relieve. shoulderMm: hombro redondeado.
 * - lightMul / lightAdd: hacia qué color se aclara la cara que mira a la luz.
 * - specColor / specK: color e intensidad del reflejo.
 */
type RaisedOpts = {
  heightMm: number;
  shoulderMm: number;
  lightMul: [number, number, number];
  lightAdd: [number, number, number];
  specColor: [number, number, number];
  specK: number;
};

const LACRE_RAISED: RaisedOpts = {
  heightMm: 0.52,
  shoulderMm: 0.2,
  lightMul: [2, 1.6, 1.6],
  lightAdd: [14, 5, 5],
  specColor: [246, 200, 192],
  specK: 0.75,
};

/** Chocolate: el relieve es más bajo y redondeado; la luz lo aclara hacia un marrón cálido. */
const CHOCOLATE_RAISED: RaisedOpts = {
  heightMm: 0.45,
  shoulderMm: 0.3,
  lightMul: [1.55, 1.45, 1.4],
  lightAdd: [8, 4, 2],
  specColor: [226, 196, 172],
  specK: 0.6,
};

function applyLacre(ctx: MaterialCtx, ro: RaisedOpts = LACRE_RAISED): Float32Array {
  const { w, h, rgb, mask, ppm, ox, oy, seed, light } = ctx;
  const n = w * h;
  const out = new Float32Array(rgb);

  // --- Perfil de la cera (en mm) -----------------------------------------
  // fondo → curva cóncava al pie (la cera sube un poco contra la pared) → pared →
  // hombro redondeado → cara de arriba plana. Silueta nítida: se arma por distancia al borde.
  const H = ro.heightMm;
  const shoulderPx = Math.max(2, ro.shoulderMm * ppm);
  const filletPx = Math.max(2, 0.22 * ppm);
  const inv = new Float32Array(n);
  for (let p = 0; p < n; p++) inv[p] = 1 - mask[p];
  const dIn = distanceInside(mask, w, h, 0.5);
  // Fuera del logo: el borde del recorte no es borde de letra (si no, aparece una línea falsa).
  const dOut = distanceInside(inv, w, h, 0.5, false);
  const z = new Float32Array(n);
  for (let p = 0; p < n; p++) {
    if (dIn[p] > 0) {
      const u = clamp01(dIn[p] / shoulderPx);
      // Pared empinada abajo, hombro redondeado arriba.
      z[p] = H * (0.18 + 0.82 * (1 - (1 - u) * (1 - u)));
    } else {
      const v = clamp01(dOut[p] / filletPx);
      // Menisco: la cera queda apenas levantada contra la pared y baja en curva cóncava.
      z[p] = H * 0.18 * (1 - v) * (1 - v);
    }
  }
  const zs = blur(z, w, h, 0.03 * ppm);
  const { gx, gy } = gradient(zs, w, h);

  // --- Luz: ventana grande arriba a la izquierda + luz de relleno a la derecha ---
  // Brillo angosto (shin alto): cada borde brilla solo si mira justo hacia esa luz,
  // así unos lados destellan y otros casi no (no un contorno parejo alrededor de la letra).
  const lights = [
    // Luz principal: la dirección medida en la foto del lacre (la de la escena).
    { d: norm3(light[0] * 0.8, light[1] * 0.8, 0.6), diff: 0.85, spec: 1.0, shin: 45 },
    // Relleno suave del lado opuesto (ambiente de la habitación).
    { d: norm3(-light[0] * 0.7, -0.35, 0.6), diff: 0.3, spec: 0.6, shin: 80 },
  ];
  const view: [number, number, number] = [0, 0, 1];
  const halfs = lights.map((l) => norm3(l.d[0] + view[0], l.d[1] + view[1], l.d[2] + view[2]));
  // Referencia: superficie plana (el fondo de cera ya está iluminado así en la foto).
  let diff0 = 0;
  let spec0 = 0;
  lights.forEach((l, k) => {
    diff0 += l.diff * Math.max(0, l.d[2]);
    spec0 += l.spec * Math.pow(Math.max(0, halfs[k][2]), l.shin);
  });

  // Sombra suave que el relieve proyecta hacia abajo a la derecha.
  const rel = new Float32Array(n);
  for (let p = 0; p < n; p++) rel[p] = clamp01(z[p] / H);
  const castRaw = new Float32Array(n);
  const k0 = lights[0].d;
  const len = H * 1.8 * ppm;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      let occ = 0;
      for (let k = 1; k <= 4; k++) {
        const t = (len * k) / 4;
        occ = Math.max(occ, sample1(rel, w, h, x + k0[0] * t, y + k0[1] * t, 0) * (1 - (k - 1) * 0.2));
      }
      castRaw[p] = occ * (1 - rel[p]);
    }
  }
  const cast = blur(castRaw, w, h, 0.22 * ppm);
  const lum = luminance(rgb, n);
  const lumSoft = blur(lum, w, h, 0.5 * ppm);
  const px: [number, number, number] = [0, 0, 0];
  const glossScale = Math.max(2, 0.35 * ppm);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      const i = p * 3;
      const sx = gx[p] * ppm;
      const sy = gy[p] * ppm;
      const cs = cast[p];
      const r0 = rel[p];
      if (Math.abs(sx) + Math.abs(sy) < 0.002 && cs < 0.003 && r0 < 0.002) continue;
      // Normal de la superficie.
      const nl = Math.hypot(sx, sy, 1);
      const nx = -sx / nl;
      const ny = -sy / nl;
      const nz = 1 / nl;
      let diff = 0;
      let spec = 0;
      lights.forEach((l, k) => {
        diff += l.diff * Math.max(0, nx * l.d[0] + ny * l.d[1] + nz * l.d[2]);
        const hv = halfs[k];
        spec += l.spec * Math.pow(Math.max(0, nx * hv[0] + ny * hv[1] + nz * hv[2]), l.shin);
      });
      // Luz difusa relativa al fondo plano: suave, nunca baja a negro (luz ambiente).
      const ratio = clamp(0.38 + 0.62 * (diff / diff0), 0.62, 1.38);
      // El brillo de la cera no es parejo: tramos que brillan, tramos apagados y destellos chicos.
      const nBig = 0.5 + 0.5 * valueNoise(x + ox, y + oy, glossScale * 2.2, seed + 41);
      const nSmall = 0.5 + 0.5 * valueNoise(x + ox, y + oy, glossScale * 0.5, seed + 77);
      const gloss = 0.15 + 0.85 * smoothstep(0.35, 0.8, nBig) + 0.6 * smoothstep(0.82, 0.97, nSmall);
      const sp = clamp01((spec - spec0) * gloss * 3.2);
      // Cara de arriba: más lisa (copia el fondo pulido del grabado).
      const k = mix(1, lumSoft[p] / Math.max(6, lum[p]), r0 * 0.75) * (1 + 0.18 * r0);
      px[0] = rgb[i] * k;
      px[1] = rgb[i + 1] * k;
      px[2] = rgb[i + 2] * k;
      // Sombra proyectada suave.
      const shadowK = 1 - 0.3 * cs;
      if (ratio < 1) {
        const m = ratio * shadowK;
        px[0] *= m;
        px[1] *= m;
        px[2] *= m;
      } else {
        // Más luz: la cera se aclara hacia un rojo más claro, no hacia blanco.
        const t = ratio - 1;
        px[0] = mix(px[0], Math.min(255, px[0] * ro.lightMul[0] + ro.lightAdd[0]), t) * shadowK;
        px[1] = mix(px[1], Math.min(255, px[1] * ro.lightMul[1] + ro.lightAdd[1]), t) * shadowK;
        px[2] = mix(px[2], Math.min(255, px[2] * ro.lightMul[2] + ro.lightAdd[2]), t) * shadowK;
      }
      // Reflejo especular de la cera (cálido, levemente rosado).
      px[0] = mix(px[0], ro.specColor[0], sp * ro.specK);
      px[1] = mix(px[1], ro.specColor[1], sp * ro.specK);
      px[2] = mix(px[2], ro.specColor[2], sp * ro.specK);
      out[i] = px[0];
      out[i + 1] = px[1];
      out[i + 2] = px[2];
    }
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Utilidades comunes de madera y cuero                                */
/* ------------------------------------------------------------------ */
/** Distancia con signo al borde del trazo, en px: positiva adentro, negativa afuera. */
function signedDistance(maskRaw: Float32Array, w: number, h: number, smoothPx = 0): Float32Array {
  const n = w * h;
  // El logo suele venir agrandado: se suaviza para que el contorno no tenga dientes.
  const mask = smoothPx > 0 ? blur(maskRaw, w, h, smoothPx) : maskRaw;
  const inv = new Float32Array(n);
  for (let p = 0; p < n; p++) inv[p] = 1 - mask[p];
  const dIn = distanceInside(mask, w, h, 0.5, false);
  const dOut = distanceInside(inv, w, h, 0.5, false);
  const sd = new Float32Array(n);
  for (let p = 0; p < n; p++) sd[p] = dIn[p] > 0 ? Math.min(dIn[p], 1e6) : -Math.min(dOut[p], 1e6);
  return sd;
}

/**
 * Luz sobre un mapa de alturas (mm): cuánto más o menos luz recibe cada punto respecto de la
 * superficie plana (1 = igual). La luz viene de `light` con la elevación indicada.
 */
function heightLighting(ctx: MaterialCtx, z: Float32Array, elevationDeg: number): Float32Array {
  const { w, h, ppm, light } = ctx;
  const { gx, gy } = gradient(z, w, h);
  const el = (elevationDeg * Math.PI) / 180;
  const lx = light[0] * Math.cos(el);
  const ly = light[1] * Math.cos(el);
  const lz = Math.sin(el);
  const out = new Float32Array(w * h);
  for (let p = 0; p < out.length; p++) {
    const sx = gx[p] * ppm;
    const sy = gy[p] * ppm;
    const len = Math.hypot(sx, sy, 1);
    out[p] = Math.max(0, (-sx * lx - sy * ly + lz) / len) / lz;
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Madera: quemado con hierro. Fondo carbonizado con la fibra a la     */
/* vista, borde más negro y deshilachado a lo largo de la veta, y un    */
/* aro tostado fino alrededor.                                          */
/* ------------------------------------------------------------------ */
function applyMadera(ctx: MaterialCtx): Float32Array {
  const { w, h, rgb, mask, ppm, ox, oy, seed } = ctx;
  const n = w * h;
  const out = new Float32Array(rgb);
  const sd0 = signedDistance(mask, w, h, 0.07 * ppm);
  const { detail } = photoDetail(ctx, 0.6);

  // Borde: la fibra (horizontal en la foto) se quema despareja, en astillas largas y finas.
  const edgeAmp = 0.1 * ppm;
  const fibA = Math.max(4, 0.55 * ppm);
  const fibB = Math.max(3, 0.22 * ppm);
  const band = edgeAmp * 2 + 3;
  const sd = new Float32Array(n);
  const core = new Float32Array(n);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      let d = sd0[p];
      if (d > -band && d < band) {
        const nx = x + ox;
        const ny = y + oy;
        d += edgeAmp * (0.8 * valueNoise(nx * 0.45, ny, fibA, seed + 7) + 0.35 * valueNoise(nx * 0.45, ny, fibB, seed + 8));
      }
      sd[p] = d;
      core[p] = smoothstep(-0.8, 0.8, d);
    }
  }

  // El hierro hunde apenas la madera: pared corta y fondo plano.
  // El bronce caliente se apoya con presión: la marca queda hundida, con cantos redondeados.
  const depthMm = 0.6;
  const wallPx = 0.5 * ppm;
  const z = new Float32Array(n);
  for (let p = 0; p < n; p++) z[p] = -depthMm * smoothstep(-wallPx * 0.4, wallPx * 0.6, sd[p]);
  const lit = heightLighting(ctx, blur(z, w, h, 0.08 * ppm), 45);
  const shadow = castShadow(ctx, core, 0.6, 0.16);
  // El sello nunca apoya ni calienta parejo: un lado quema un poco más que el otro.
  const tiltA = ((seed % 628) / 100);
  const tiltX = Math.cos(tiltA);
  const tiltY = Math.sin(tiltA);

  const tex: [number, number, number] = [0, 0, 0];
  const px: [number, number, number] = [0, 0, 0];
  const rimPx = 0.5 * ppm;
  const haloNearPx = 0.5 * ppm;
  const haloFarPx = 2.0 * ppm;
  const heatPx = 7 * ppm;
  const fiberPx = Math.max(1.5, 0.05 * ppm);
  const sparsePx = Math.max(3, 0.5 * ppm);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      const d = sd[p];
      if (d < -haloFarPx * 4) continue;
      const i = p * 3;
      const nx = x + ox;
      const ny = y + oy;
      let r = rgb[i];
      let g = rgb[i + 1];
      let b = rgb[i + 2];
      const c0 = core[p];
      const side = ((x / w - 0.5) * tiltX + (y / h - 0.5) * tiltY) * 2;
      const heat = clamp01(0.5 + 0.34 * valueNoise(nx, ny, heatPx, seed + 101) + 0.3 * side);
      // Donde calentó menos, la marca queda un poco más clara (se ve algo de madera).
      const c = c0 * mix(0.84, 1, smoothstep(0.1, 0.5, heat));

      // Aro tostado: fino y marcado pegado al trazo, más ancho y tenue después. Despareja.
      if (c0 < 0.999) {
        const dist = Math.max(0, -d);
        const hv = 0.65 + 0.7 * (0.5 + 0.5 * valueNoise(nx * 0.35, ny, 0.9 * ppm, seed + 3));
        const near = Math.exp(-dist / (haloNearPx * hv));
        const far = Math.exp(-dist / (haloFarPx * hv));
        // Tostado: la madera vira a naranja oscuro (baja más el azul y el verde que el rojo).
        const hk = mix(0.55, 1.4, heat);
        const t1 = Math.min(1, near * 0.8 * hk);
        const t2 = Math.min(1, far * 0.46 * hk);
        r *= (1 - 0.22 * t1) * (1 - 0.12 * t2);
        g *= (1 - 0.52 * t1) * (1 - 0.3 * t2);
        b *= (1 - 0.8 * t1) * (1 - 0.5 * t2);
      }

      if (c > 0.001) {
        // Fondo: textura real de madera quemada, con la veta de la foto todavía a la vista.
        let br = 40;
        let bg = 24;
        let bb = 14;
        if (ctx.burnTex) {
          ctx.burnTex(x, y, tex);
          br = tex[0] * 1.5 + 8;
          bg = tex[1] * 1.15 + 2;
          bb = tex[2] * 0.85;
        }
        const dt = Math.pow(clamp(detail[p], 0.6, 1.4), 1.4);
        // Borde del trazo: casi negro (ahí el hierro quema más). Centro: marrón oscuro.
        const inner = smoothstep(0, rimPx, d);
        // Calor desparejo: zonas apenas más claras.
        const tone = 0.82 * mix(0.6, 1, inner) * mix(1.2, 0.8, heat) * dt;
        br *= tone;
        bg *= tone;
        bb *= tone;
        // Fibras sueltas que quedan claras sobre el carbón.
        const fiber =
          smoothstep(0.35, 0.8, valueNoise(nx * 0.11, ny, fiberPx, seed + 31)) *
          smoothstep(0.1, 0.6, valueNoise(nx * 0.4, ny, sparsePx, seed + 37)) *
          inner;
        br = mix(br, 172, fiber * 0.6);
        bg = mix(bg, 104, fiber * 0.6);
        bb = mix(bb, 48, fiber * 0.6);
        r = mix(r, br, c);
        g = mix(g, bg, c);
        b = mix(b, bb, c);
      }

      px[0] = r;
      px[1] = g;
      px[2] = b;
      const s = clamp(mix(1, lit[p], 0.6), 0.55, 1.16) * (1 - 0.45 * shadow[p]);
      shadeNatural(px, s, 0.5);
      out[i] = px[0];
      out[i + 1] = px[1];
      out[i + 2] = px[2];
    }
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Cuero: bajorrelieve en caliente. El fondo queda prensado (más        */
/* oscuro y liso), con paredes redondeadas que se leen por la luz.      */
/* ------------------------------------------------------------------ */
function applyCuero(ctx: MaterialCtx): Float32Array {
  const { w, h, rgb, mask, ppm, ox, oy, seed } = ctx;
  const n = w * h;
  const out = new Float32Array(rgb);
  const sd = signedDistance(mask, w, h, 0.08 * ppm);
  const depthMm = 0.8;
  const wallPx0 = 0.62 * ppm;
  const sagPx = 1.7 * ppm;
  const z = new Float32Array(n);
  const floor = new Float32Array(n);
  const core = new Float32Array(n);
  // La prensa no entra pareja: el bisel es más ancho en unos tramos, la profundidad cambia de un
  // lado al otro, y en algunos tramos queda un segundo escalón (doble borde) junto a la pared.
  const vary = new Float32Array(n);
  const tiltA = (seed % 628) / 100;
  const tiltX = Math.cos(tiltA);
  const tiltY = Math.sin(tiltA);
  const wallVarPx = 3.5 * ppm;
  const depthVarPx = 9 * ppm;
  const dblVarPx = 4.5 * ppm;
  const reach = sagPx * 5;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      const d = sd[p];
      core[p] = smoothstep(-0.8, 0.8, d);
      if (d < -reach) continue;
      const nx = x + ox;
      const ny = y + oy;
      const wv = 1 + 0.4 * valueNoise(nx, ny, wallVarPx, seed + 71);
      const side = ((x / w - 0.5) * tiltX + (y / h - 0.5) * tiltY) * 2;
      const dv = clamp(1 + 0.2 * valueNoise(nx, ny, depthVarPx, seed + 73) + 0.16 * side, 0.65, 1.35);
      vary[p] = dv;
      const wallPx = wallPx0 * wv;
      // Hombro redondeado que empieza afuera del trazo (bisel), pared y fondo.
      const t = smoothstep(-wallPx * 0.5, wallPx * 0.75, d);
      // Segundo escalón más adentro, solo en algunos tramos.
      const dbl = smoothstep(0.05, 0.55, valueNoise(nx, ny, dblVarPx, seed + 79));
      const t2 = smoothstep(wallPx * 0.7, wallPx * 1.7, d);
      const prof = mix(t, 0.7 * t + 0.3 * t2, dbl);
      floor[p] = t;
      // El cuero de alrededor cede hacia la marca (la luz y la sombra se proyectan hacia afuera).
      const sag = d < 0 ? Math.exp(d / sagPx) : 1;
      z[p] = -depthMm * dv * prof - 0.24 * dv * sag * (1 - t);
    }
  }
  const lit = heightLighting(ctx, blur(z, w, h, 0.13 * ppm), 36);
  // Sombra dentro del hueco: mezcla de una corta y una larga, según el tramo.
  const shadowNear = castShadow(ctx, core, 0.55, 0.2);
  const shadowFar = castShadow(ctx, core, 1.5, 0.5);
  const { detail } = photoDetail(ctx, 0.4);
  const tex: [number, number, number] = [0, 0, 0];
  const px: [number, number, number] = [0, 0, 0];
  const aoPx = 0.8 * ppm;
  const tonePx = 5 * ppm;
  const shVarPx = 3 * ppm;

  // Color del fondo prensado: el MISMO cuero de la foto, más oscuro y tostado (así sirve para
  // cualquier cuero: suela, chocolate, natural). De la textura real de cuero marcado se toma
  // solo el relieve (zonas más claras y más oscuras), no su color: si no, en un cuero que no es
  // igual al de la textura el fondo queda gris o lavado.
  const PRESS: [number, number, number] = [0.56, 0.47, 0.5];
  const base = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
  for (let p = 0; p < n; p++) {
    base[0][p] = rgb[p * 3];
    base[1][p] = rgb[p * 3 + 1];
    base[2][p] = rgb[p * 3 + 2];
  }
  const baseSoft = base.map((c) => blur(c, w, h, 1.2 * ppm));
  let texDetail: Float32Array | null = null;
  if (ctx.burnTex) {
    const tl = new Float32Array(n);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const p = y * w + x;
        if (sd[p] < -wallPx0) continue;
        ctx.burnTex(x, y, tex);
        tl[p] = 0.3 * tex[0] + 0.59 * tex[1] + 0.11 * tex[2];
      }
    }
    const tlSoft = blur(tl, w, h, 2.5 * ppm);
    texDetail = new Float32Array(n);
    for (let p = 0; p < n; p++) texDetail[p] = tlSoft[p] > 1 ? clamp(tl[p] / tlSoft[p], 0.7, 1.35) : 1;
  }

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      const d = sd[p];
      if (d < -reach) continue;
      const i = p * 3;
      const f = floor[p];
      const nx = x + ox;
      const ny = y + oy;
      let r = rgb[i];
      let g = rgb[i + 1];
      let b = rgb[i + 2];
      if (f > 0.001) {
        // Fondo prensado: el cuero de la foto oscurecido, con el relieve de la textura marcada.
        const td = texDetail ? texDetail[p] : 1;
        const br = baseSoft[0][p] * PRESS[0] * td;
        const bg = baseSoft[1][p] * PRESS[1] * td;
        const bb = baseSoft[2][p] * PRESS[2] * td;
        const dt = mix(1, clamp(detail[p], 0.8, 1.2), 0.6);
        // El calor no es parejo: manchas suaves más y menos oscuras.
        const heat = 0.5 + 0.5 * valueNoise(nx, ny, tonePx, seed + 61);
        // Contra las paredes el fondo recibe menos luz.
        const ao = 1 - 0.1 * (1 - smoothstep(0, aoPx, d));
        const tone = 0.98 * mix(0.88, 1.08, heat) * dt * ao;
        r = mix(r, br * tone, f);
        g = mix(g, bg * tone, f);
        b = mix(b, bb * tone, f);
      }
      px[0] = r;
      px[1] = g;
      px[2] = b;
      // La sombra cambia a lo largo del borde: en unos tramos es más larga, en otros más intensa.
      const sv = 0.5 + 0.5 * valueNoise(nx, ny, shVarPx, seed + 83);
      const sh = mix(shadowNear[p], shadowFar[p], sv) * mix(0.65, 1.2, 0.5 + 0.5 * valueNoise(nx, ny, shVarPx * 1.7, seed + 89));
      const s = clamp(mix(1, lit[p], 0.55), 0.68, 1.32) * (1 - 0.25 * clamp01(sh) * vary[p] * f);
      if (s < 1) {
        // Sombra cálida: el azul baja más que el rojo.
        px[0] *= Math.pow(s, 0.85);
        px[1] *= s;
        px[2] *= Math.pow(s, 1.25);
      } else {
        // El canto que mira a la luz brilla (cuero alisado por la prensa).
        shadeNatural(px, 1 + (s - 1) * 1.9, 0.42);
      }
      out[i] = px[0];
      out[i + 1] = px[1];
      out[i + 2] = px[2];
    }
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Marcado prensado genérico (jabón, chocolate, cuerina, cartón):      */
/* hundimiento con pared redondeada, sombra, fondo comprimido y,        */
/* opcionalmente, brillo del fondo (material fundido) o quemado.        */
/* ------------------------------------------------------------------ */
type PressOpts = {
  /** Profundidad del hundimiento (mm). */
  depthMm: number;
  /** Ancho de la pared (mm): más ancho = borde más redondeado. */
  wallMm: number;
  /** Suavizado del contorno (mm) y cuánto se corre el borde por la textura (mm). */
  edgeSmoothMm: number;
  edgeNoiseMm: number;
  edgeNoiseScaleMm: number;
  /** Color del fondo respecto de la foto (multiplica R, G, B): comprimido = más oscuro. */
  floorMul: [number, number, number];
  /** Cuánto se alisa la textura en el fondo (0 = igual que la foto, 1 = liso). */
  floorSmooth: number;
  /** Variación de tono del fondo (0-1). */
  floorVar: number;
  /** Material desplazado alrededor del trazo: reborde levantado (mm) y su ancho (mm). */
  rimHeightMm?: number;
  rimMm?: number;
  /** Elevación de la luz (grados) e intensidad de la luz/sombra del relieve. */
  lightElevDeg: number;
  shadeK: number;
  /** Sombra que la pared proyecta sobre el fondo. */
  shadowMm: number;
  shadowK: number;
  /** Brillo especular (0 = mate). `gloss` en paredes y bordes, `floorGloss` extra en el fondo. */
  gloss: number;
  floorGloss?: number;
  shininess?: number;
  specColor?: [number, number, number];
  /** Oclusión: el fondo se oscurece junto a todas las paredes (se lee la letra entera). */
  aoK?: number;
  aoMm?: number;
  /** Suavizado del relieve (mm): materiales blandos o translúcidos (jabón) tienen cantos más redondos. */
  reliefBlurMm?: number;
  /** Variación del ancho de la pared a lo largo del borde (0-1): el material no cede parejo. */
  wallVar?: number;
  /** Ondulaciones mínimas del fondo (mm de alto): el fondo no queda perfectamente liso. */
  floorBumpMm?: number;
  /** Canto vivo arriba y pared que se redondea al llegar al fondo (sello sobre material blando). */
  sharpTop?: boolean;
  /** Pared recta (chaflán): se ve como una banda pareja de luz o sombra, como en un sello real. */
  chamfer?: boolean;
  /** Intensidad de la luz del relieve del lado iluminado (por defecto, igual que `shadeK`). */
  shadeKLight?: number;
  /** Cuánto aclaran las paredes que miran a la luz (0.45 por defecto). */
  highlightK?: number;
  /** Luz mínima y máxima del relieve (las paredes en sombra no bajan de `shadeMin`). */
  shadeMin?: number;
  shadeMax?: number;
  /** Color de la sombra: exponentes por canal (menor = el canal baja menos). Cálida por defecto. */
  shadowTint?: [number, number, number];
  /** Quemado (cartón con calor). */
  burn?: {
    /** Tostado: multiplica la foto por canal (conserva la fibra y el color propio del papel). */
    mul: [number, number, number];
    /** Marrón fijo que se mezcla con lo anterior (iguala cartones de distinto color). */
    color: [number, number, number];
    colorMix: number;
    /** Mezcla con el marrón fijo en papel sin color (cartón gris): se quema más oscuro. */
    colorMixNeutral?: number;
    /** Cuánto se acentúa la fibra dentro de la marca (1 = como la foto). */
    detailK: number;
    /** Borde del trazo más oscuro (0-1). */
    edgeDark: number;
    /** Aro tostado alrededor (mm), intensidad y tinte (multiplica R, G, B en el aro). */
    haloMm: number;
    haloK: number;
    haloTint: [number, number, number];
    /** Oscuridad final del quemado (multiplica el color; 1 = sin cambio). */
    darkness?: number;
  };
};

function applyPressed(ctx: MaterialCtx, o: PressOpts): Float32Array {
  const { w, h, rgb, mask, ppm, light, ox, oy, seed } = ctx;
  const n = w * h;
  const out = new Float32Array(rgb);
  const sd = signedDistance(mask, w, h, o.edgeSmoothMm * ppm);
  // Cerca del borde la distancia entera deja escalones: se afina a subpíxel con la máscara suave.
  {
    const ms = blur(mask, w, h, Math.max(0.7, o.edgeSmoothMm * ppm));
    const gm = gradient(ms, w, h);
    for (let p = 0; p < n; p++) {
      // La distancia por píxeles cuenta 1 desde el primer píxel de cada lado: el borde real
      // está a medio píxel. Sin esta corrección queda un escalón doble (una línea) en el borde.
      sd[p] -= Math.sign(sd[p]) * 0.5;
      const a = Math.abs(sd[p]);
      if (a > 2) continue;
      const g = Math.hypot(gm.gx[p], gm.gy[p]);
      if (g < 0.04) continue;
      // Mezcla gradual con la distancia entera (sin salto donde termina el afinado).
      const fine = clamp((ms[p] - 0.5) / g, -2, 2);
      sd[p] = mix(fine, sd[p], smoothstep(0.5, 1.6, a));
    }
  }
  const edgeAmp = o.edgeNoiseMm * ppm;
  const edgeScale = Math.max(2, o.edgeNoiseScaleMm * ppm);
  const band = edgeAmp * 2 + 3;
  const core = new Float32Array(n);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      let d = sd[p];
      if (edgeAmp > 0 && d > -band && d < band) {
        d +=
          edgeAmp *
          (valueNoise(x + ox, y + oy, edgeScale, seed + 7) + 0.4 * valueNoise(x + ox, y + oy, edgeScale * 0.4, seed + 8));
      }
      sd[p] = d;
      core[p] = smoothstep(-0.7, 0.7, d);
    }
  }

  // Relieve: pared redondeada, fondo plano y (opcional) reborde de material desplazado.
  const wallPx = Math.max(1, o.wallMm * ppm);
  const rimPx = Math.max(1, (o.rimMm ?? 0) * ppm);
  const depthVarPx = 8 * ppm;
  const wallVarPx = Math.max(3, 2.2 * ppm);
  const bumpPx = Math.max(3, 0.9 * ppm);
  const z = new Float32Array(n);
  const floor = new Float32Array(n);
  const reach = Math.max(wallPx, rimPx * 4, (o.burn?.haloMm ?? 0) * ppm * 5) + 4;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      const d = sd[p];
      if (d < -reach) continue;
      const wp = o.wallVar ? wallPx * (1 + o.wallVar * valueNoise(x + ox, y + oy, wallVarPx, seed + 19)) : wallPx;
      const u = clamp01((d + wp * 0.5) / wp);
      const t = o.sharpTop ? 1 - (1 - u) * (1 - u) : o.chamfer ? u : smoothstep(-wp * 0.5, wp * 0.5, d);
      floor[p] = t;
      const dv = 1 + 0.18 * valueNoise(x + ox, y + oy, depthVarPx, seed + 5);
      let zz = -o.depthMm * dv * t;
      if (o.floorBumpMm) {
        zz +=
          o.floorBumpMm *
          t *
          (valueNoise(x + ox, y + oy, bumpPx, seed + 29) + 0.5 * valueNoise(x + ox, y + oy, bumpPx * 0.4, seed + 31));
      }
      if (o.rimHeightMm && d < 0) zz += o.rimHeightMm * Math.exp(d / rimPx) * (1 - t);
      z[p] = zz;
    }
  }
  const zs = blur(z, w, h, Math.max(0.45, (o.reliefBlurMm ?? 0.05) * ppm));
  const lit = heightLighting(ctx, zs, o.lightElevDeg);
  const shadow = castShadow(ctx, core, o.shadowMm, Math.max(0.05, o.shadowMm * 0.3));
  const { gx, gy } = gradient(zs, w, h);
  const { lum, lumSoft } = photoDetail(ctx, 0.5);

  // Brillo: luz a la elevación indicada, cámara desde arriba.
  const el = (o.lightElevDeg * Math.PI) / 180;
  const L = norm3(light[0] * Math.cos(el), light[1] * Math.cos(el), Math.sin(el));
  const H = norm3(L[0], L[1], L[2] + 1);
  const shin = o.shininess ?? 30;
  const spec0 = Math.pow(Math.max(0, H[2]), shin);
  const sc = o.specColor ?? [248, 244, 236];
  const tonePx = 5 * ppm;
  const px: [number, number, number] = [0, 0, 0];
  const burn = o.burn;
  const haloPx = burn ? Math.max(1, burn.haloMm * ppm) : 1;
  const tint = o.shadowTint ?? [0.9, 1, 1.15];
  const aoPx = Math.max(1, (o.aoMm ?? 0.5) * ppm);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      const d = sd[p];
      if (d < -reach) continue;
      const i = p * 3;
      const nx = x + ox;
      const ny = y + oy;
      const f = floor[p];
      let r = rgb[i];
      let g = rgb[i + 1];
      let b = rgb[i + 2];

      if (burn && d < 0.5) {
        // Aro tostado: el papel alrededor se dora, desparejo.
        const hv = 0.6 + 0.8 * (0.5 + 0.5 * valueNoise(nx, ny, 1.2 * ppm, seed + 3));
        const t = burn.haloK * Math.exp(Math.min(0, d) / (haloPx * hv));
        r *= mix(1, burn.haloTint[0], t);
        g *= mix(1, burn.haloTint[1], t);
        b *= mix(1, burn.haloTint[2], t);
      }

      if (f > 0.001) {
        // Fondo comprimido: textura más lisa (fibra o grano aplastado) y tono propio.
        const smooth = lumSoft[p] / Math.max(6, lum[p]);
        const k = mix(1, smooth, o.floorSmooth * f);
        const heat = 1 + o.floorVar * valueNoise(nx, ny, tonePx, seed + 61);
        let fr = rgb[i] * k * o.floorMul[0] * heat;
        let fg = rgb[i + 1] * k * o.floorMul[1] * heat;
        let fb = rgb[i + 2] * k * o.floorMul[2] * heat;
        if (burn) {
          // Quemado: la foto tostada (conserva la fibra, acentuada) llevada hacia marrón; borde más oscuro.
          const inner = smoothstep(0, 0.5 * ppm, d);
          const heat2 = 0.88 + 0.24 * (0.5 + 0.5 * valueNoise(nx, ny, tonePx, seed + 101));
          const det = Math.pow(clamp(lum[p] / Math.max(6, lumSoft[p]), 0.6, 1.5), burn.detailK);
          const k2 = det * heat2 * mix(1 - burn.edgeDark, 1, inner) * (burn.darkness ?? 1);
          // Papel neutro (cartón gris) se quema a marrón oscuro; el kraft, ya marrón, a un tostado rojizo.
          const sat = (rgb[i] - rgb[i + 2]) / Math.max(20, rgb[i]);
          const cm = mix(burn.colorMixNeutral ?? burn.colorMix, burn.colorMix, smoothstep(0.08, 0.3, sat));
          fr = mix(rgb[i] * burn.mul[0], burn.color[0], cm) * k2;
          fg = mix(rgb[i + 1] * burn.mul[1], burn.color[1], cm) * k2;
          fb = mix(rgb[i + 2] * burn.mul[2], burn.color[2], cm) * k2;
        }
        r = mix(r, fr, f);
        g = mix(g, fg, f);
        b = mix(b, fb, f);
      }

      px[0] = r;
      px[1] = g;
      px[2] = b;
      let s = clamp(mix(1, lit[p], lit[p] < 1 ? o.shadeK : o.shadeKLight ?? o.shadeK), o.shadeMin ?? 0.5, o.shadeMax ?? 1.45) * (1 - o.shadowK * shadow[p] * f);
      if (o.aoK) s *= 1 - o.aoK * f * (1 - smoothstep(0, aoPx, d - wallPx * 0.5));
      if (s < 1) {
        px[0] *= Math.pow(s, tint[0]);
        px[1] *= Math.pow(s, tint[1]);
        px[2] *= Math.pow(s, tint[2]);
      } else {
        shadeNatural(px, s, o.highlightK ?? 0.45);
      }

      // Reflejo especular: paredes que miran a la luz y fondo fundido o alisado.
      if (o.gloss > 0 || o.floorGloss) {
        const sx = gx[p] * ppm;
        const sy = gy[p] * ppm;
        const nl = Math.hypot(sx, sy, 1);
        const nd = Math.max(0, (-sx * H[0] - sy * H[1] + H[2]) / nl);
        const sp = Math.max(0, Math.pow(nd, shin) - spec0);
        const fg2 = (o.floorGloss ?? 0) * f * clamp01(Math.max(0, lum[p] - lumSoft[p] * 0.98) / 40 + 0.15);
        const t = clamp01(sp * o.gloss * 2.2 + fg2);
        px[0] = mix(px[0], sc[0], t);
        px[1] = mix(px[1], sc[1], t);
        px[2] = mix(px[2], sc[2], t);
      }
      out[i] = px[0];
      out[i + 1] = px[1];
      out[i + 2] = px[2];
    }
  }
  return out;
}

/** Jabón: hundimiento blando, borde redondeado y algo de material empujado alrededor. */
function applyJabon(ctx: MaterialCtx): Float32Array {
  return applyPressed(ctx, {
    // Jabón blando y translúcido: canto arriba y pared que se redondea al fondo, pero nada perfecto:
    // el borde se corre un poco, la pared cambia de ancho, el fondo ondula apenas y la sombra es difusa.
    sharpTop: true,
    depthMm: 0.95,
    wallMm: 1.1,
    wallVar: 0.45,
    floorBumpMm: 0.03,
    reliefBlurMm: 0.18,
    edgeSmoothMm: 0.1,
    edgeNoiseMm: 0.06,
    edgeNoiseScaleMm: 0.55,
    floorMul: [0.96, 0.94, 0.9],
    floorSmooth: 0.2,
    floorVar: 0.03,
    lightElevDeg: 42,
    shadeK: 0.38,
    shadeKLight: 0.7,
    shadeMin: 0.84,
    highlightK: 0.8,
    aoK: 0.05,
    aoMm: 1.3,
    shadowMm: 0.6,
    shadowK: 0,
    gloss: 0,
    shadowTint: [0.8, 1, 1.6],
  });
}

/** Chocolate: el bronce funde la superficie; el hueco queda liso y brillante. */
function applyChocolate(ctx: MaterialCtx): Float32Array {
  return applyPressed(ctx, {
    depthMm: 0.8,
    wallMm: 0.22,
    edgeSmoothMm: 0.06,
    edgeNoiseMm: 0.03,
    edgeNoiseScaleMm: 0.6,
    floorMul: [0.9, 0.86, 0.84],
    floorSmooth: 0.9,
    floorVar: 0.05,
    rimHeightMm: 0.06,
    rimMm: 0.25,
    lightElevDeg: 40,
    shadeK: 0.9,
    shadowMm: 0.6,
    shadowK: 0.45,
    gloss: 0.9,
    floorGloss: 0.1,
    shininess: 40,
    specColor: [236, 214, 196],
  });
}

/** Cuerina: bajorrelieve con calor; el fondo queda más oscuro y con brillo plástico. */
function applyCuerina(ctx: MaterialCtx): Float32Array {
  return applyPressed(ctx, {
    shadeKLight: 0.6,
    highlightK: 0.3,
    chamfer: true,
    shadeMin: 0.7,
    depthMm: 0.6,
    wallMm: 0.7,
    edgeSmoothMm: 0.05,
    edgeNoiseMm: 0.01,
    edgeNoiseScaleMm: 0.8,
    floorMul: [0.66, 0.67, 0.72],
    floorSmooth: 0.6,
    floorVar: 0.04,
    lightElevDeg: 45,
    shadeK: 0.45,
    shadowMm: 0.5,
    shadowK: 0,
    gloss: 0.2,
    floorGloss: 0.06,
    shininess: 30,
    specColor: [196, 204, 220],
    shadowTint: [1, 1, 0.95],
  });
}

/** Cartón a presión: bajorrelieve sin color; la fibra aplastada queda apenas más oscura. */
function applyCartonPresion(ctx: MaterialCtx): Float32Array {
  return applyPressed(ctx, {
    shadeKLight: 1.0,
    highlightK: 1.3,
    chamfer: true,
    shadeMin: 0.7,
    depthMm: 0.6,
    wallMm: 0.8,
    edgeSmoothMm: 0.05,
    edgeNoiseMm: 0.02,
    edgeNoiseScaleMm: 0.8,
    floorMul: [0.82, 0.8, 0.79],
    floorSmooth: 0.3,
    floorVar: 0.05,
    lightElevDeg: 45,
    shadeK: 0.45,
    shadowMm: 0.5,
    shadowK: 0,
    gloss: 0,
    shadowTint: [0.92, 1, 1.1],
  });
}

/** Cartón con calor: quemado marrón con la fibra a la vista y hundimiento leve. */
function applyCartonCalor(ctx: MaterialCtx): Float32Array {
  return applyPressed(ctx, {
    depthMm: 0.35,
    wallMm: 0.35,
    edgeSmoothMm: 0.05,
    edgeNoiseMm: 0.03,
    edgeNoiseScaleMm: 0.8,
    floorMul: [1, 1, 1],
    floorSmooth: 0,
    floorVar: 0.08,
    lightElevDeg: 40,
    shadeK: 0.6,
    shadowMm: 0.4,
    shadowK: 0.15,
    gloss: 0,
    burn: {
      mul: [0.6, 0.38, 0.22],
      color: [60, 44, 32],
      colorMix: 0.25,
      colorMixNeutral: 0.62,
      detailK: 2.6,
      edgeDark: 0.1,
      haloMm: 0.6,
      haloK: 0.9,
      haloTint: [0.92, 0.72, 0.5],
      // 25 % más oscuro (pedido 17/11).
      darkness: 0.75,
    },
  });
}

function norm3(x: number, y: number, z: number): [number, number, number] {
  const l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
}

export function applyMaterial(material: SceneMaterial, ctx: MaterialCtx): Float32Array {
  switch (material) {
    case 'pan':
      return applyPan(ctx);
    case 'fruta':
      return applyFruta(ctx);
    case 'ceramica':
      return applyCeramica(ctx);
    case 'hielo':
      return applyHielo(ctx);
    case 'lacre':
      return applyLacre(ctx);
    case 'chocolate-relieve':
      return applyLacre(ctx, CHOCOLATE_RAISED);
    case 'madera':
      return applyMadera(ctx);
    case 'cuero':
      return applyCuero(ctx);
    case 'jabon':
      return applyJabon(ctx);
    case 'chocolate':
      return applyChocolate(ctx);
    case 'cuerina':
      return applyCuerina(ctx);
    case 'carton-presion':
      return applyCartonPresion(ctx);
    case 'carton-calor':
      return applyCartonCalor(ctx);
  }
}
